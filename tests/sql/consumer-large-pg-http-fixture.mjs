/** Real API transport only. NEVER mint/insert a command reservation or intent. */
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { fixture } from './stop-following/owned-fixture.mjs'
import { sourceImport, sha, safeError, safeRpcSummary } from './workspace-rows-durable-v2-source.mjs'
import { consumerApiPaths, safeConsumerRequests, observeConsumerProjection } from './consumer-pg-source.mjs'
import { verifyLargeConsumerSource, largeResourceTables } from './consumer-large-pg-source.mjs'
verifyLargeConsumerSource()
const { consumerLargePostgresWorkspace } = await sourceImport('tests/fixtures/consumerLargePostgresWorkspace.ts')
export async function consumerLargeHttpFixture(evidence, browserOrigin) {
  const browser = new URL(browserOrigin)
  assert.equal(browser.hostname, '127.0.0.1'); assert.equal(browser.protocol, 'http:'); assert.equal(browser.origin, browserOrigin)
  const h = await fixture(evidence)
  let server, closed = false
  const requests = [], errors = [], inflight = new Set()
  try {
    const snapshot = consumerLargePostgresWorkspace(), owner = await h.consumer(snapshot)
    // Enrollment and the original synthetic pool are fixture setup, not an
    // allocator. A 0-row pre-reservation inventory is asserted before UI mount.
    const inventory = async () => Object.fromEntries(await Promise.all(largeResourceTables.map(async table => [table,
      Number((await h.scalar(`select count(*) n from ${table}`)).n)])))
    const controls = async () => ({ pool: (await h.scalar('select to_jsonb(p) value from ta_resource_reservations.pool p')).value,
      scopeHash: sha((await h.scalar("select coalesce(jsonb_agg(to_jsonb(s) order by user_id),'[]'::jsonb)::text value from ta_resource_reservations.rpc_scope s")).value) })
    const initialInventory = await inventory(), initialControls = await controls()
    assert(Object.values(initialInventory).every(value => value === 0), 'No prior command resources allowed')
    server = createServer((req, res) => {
      let stage = 'request-path'
      const task = (async () => {
        assert(consumerApiPaths.includes(req.url), 'Unexpected consumer API route')
        const chunks = []; for await (const chunk of req) chunks.push(chunk)
        const rawBody = Buffer.concat(chunks).toString(), body = rawBody ? JSON.parse(rawBody) : undefined
        const headers = Object.fromEntries(Object.entries(req.headers).filter(([, value]) => typeof value === 'string'))
        const entry = { path: req.url, method: req.method, action: body?.action, commandId: body?.commandId,
          targetCommandId: body?.targetCommandId, requestSha256: sha(rawBody) }; requests.push(entry)
        if (req.url !== '/api/health' && req.method === 'POST') {
          stage = 'original-authority'
          entry.authorizationMatched = headers.authorization === 'Bearer ' + owner.accessToken
          entry.originMatched = headers.origin === browserOrigin
          assert(entry.authorizationMatched && entry.originMatched)
        }
        if (req.url === '/api/automation-settings' && req.method !== 'OPTIONS') {
          assert(req.method === 'POST' && body?.action === 'read' && Object.keys(body).length === 1)
        }
        stage = 'original-api'
        const response = (await h.cold({ path: req.url, method: req.method, rawBody, headers }, {
          PJSDAS_CONNECTED_AUTHORITY: 'transactional', PJSDAS_ALLOWED_WEB_ORIGINS: browserOrigin,
          PJSDAS_WORKSPACE_ROWS_DURABLE_INTENT_ADMISSION: '1',
        }, 'consumer-http')).result
        entry.status = response.status
        if (req.url === '/api/workspace') entry.projection = observeConsumerProjection(req.method, body, response.rawBody)
        if (req.url === '/api/automation-settings' && req.method === 'POST') {
          assert.equal(response.status, 401); assert.equal(JSON.parse(response.rawBody).code, 'AUTH_INVALID')
          entry.expectedAncillaryDenial = true
        }
        if (body?.action === 'command') {
          stage = 'actual-prior-reservation-refusal'
          const result = JSON.parse(response.rawBody)
          assert.equal(response.status, 403); assert.equal(result.code, 'AUTH_FORBIDDEN'); assert.equal(result.retryable, false)
          entry.actualPriorReservationRefusal = true
        }
        res.writeHead(response.status, response.headers); res.end(response.rawBody)
      })().catch(error => { errors.push({ stage, ...safeError(error) }); res.destroy() })
      inflight.add(task); void task.finally(() => inflight.delete(task))
    })
    await new Promise((ok, no) => { server.once('error', no); server.listen(0, '127.0.0.1', ok) })
    return { origin: 'http://127.0.0.1:' + server.address().port, account: owner.ids.userId, accessToken: owner.accessToken,
      snapshot, requests, errors, initialInventory,
      current: () => h.current(owner), ledger: () => h.ledger(owner),
      safeRequests: () => safeConsumerRequests(requests).map((value, index) => ({ ...value,
        ...(['command', 'undo'].includes(requests[index].action) ? { commandIdHash: sha(requests[index].commandId), requestSha256: requests[index].requestSha256 } : {}),
        ...(requests[index].actualPriorReservationRefusal ? { actualPriorReservationRefusal: true } : {}) })),
      async assertNoAllocation() {
        // The page is closed by the caller; finish its already-started original
        // API workers before taking final inventory, not merely active PG fetches.
        while (inflight.size) await Promise.allSettled([...inflight])
        await h.drain()
        assert.deepEqual(await inventory(), initialInventory); assert.deepEqual(await controls(), initialControls)
        const owners = (await h.db.query('select to_jsonb(o) value from ta_resource_reservations.owner o')).rows.map(row => row.value)
        assert.deepEqual(owners, [{ user_id: owner.ids.userId, held: 0, occupied: 0, present: 0, rpc_peak_occupied: 0 }])
        const admissions = h.calls.filter(call => call.path.endsWith('/pjsdas_rows_v1_large_v2_intent_admit'))
        assert(admissions.length > 0, 'Must reach actual SQL admission, not merely fail UI transport')
        for (const call of admissions) { assert.equal(call.status, 403); assert.equal(call.output.code, '42501'); assert.match(call.output.message, /prior complete-intent reservation required/) }
        assert(!h.calls.some(call => call.path.endsWith('/pjsdas_rows_v1_large_v2_attempt_begin')))
        return { resourceCounts: await inventory(), controlsUnchanged: true, ownerZeroAccounting: true,
          sqlAdmissionRefusals: admissions.length, rpc: safeRpcSummary(h.calls) }
      },
      async close() {
        if (closed) return; closed = true
        const failures = [], attempt = async fn => { try { await fn() } catch (error) { failures.push(error) } }
        await attempt(async () => { server.closeAllConnections(); if (server.listening) await new Promise((ok, no) => server.close(error => error ? no(error) : ok())) })
        await attempt(async () => { while (inflight.size) await Promise.allSettled([...inflight]) })
        await attempt(() => h.close()); await attempt(() => verifyLargeConsumerSource())
        await attempt(() => assert.deepEqual(errors, []))
        if (failures.length) throw new AggregateError(failures, 'Large consumer cleanup failed')
      },
    }
  } catch (error) {
    if (server?.listening) { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)) }
    try { await h.close() } catch (cleanup) { throw new AggregateError([error, cleanup], 'Large consumer setup cleanup failed') }
    throw error
  }
}
