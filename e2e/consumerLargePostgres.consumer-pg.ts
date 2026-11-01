import { test, expect, type Page } from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { AUTH_KEY, BACKEND, session } from './fixtures/todayWorkspace.js'
import { installConsumerBrowserBootstrap } from '../tests/fixtures/consumerBrowserBootstrap.js'
import { guardMockApplicationRequests } from './support/mockApplicationRequests.js'
import type { consumerLargeHttpFixture } from '../tests/sql/consumer-large-pg-http-fixture.mjs'
import { largeConsumerCase, verifyLargeConsumerSource } from '../tests/sql/consumer-large-pg-source.mjs'
import { sha, safeError } from '../tests/sql/workspace-rows-durable-v2-source.mjs'
const browserOrigin = 'http://127.0.0.1:4178'
type Harness = Awaited<ReturnType<typeof consumerLargeHttpFixture>>
const writes = (h: Harness) => h.requests.filter(request => ['command', 'undo'].includes(request.action))
async function state(page: Page, account: string) {
  await expect.poll(() => page.evaluate(async account => {
    const path = '/pjsdas/src/cloud/accountCacheLease.ts'
    const lease = await import(path) as typeof import('../src/cloud/accountCacheLease.js')
    return lease.isAccountCacheSessionResolved() && lease.currentAccountCacheSession() === account
  }, account)).toBe(true)
  return page.evaluate(async account => {
    const dbPath = '/pjsdas/src/db.ts', clientPath = '/pjsdas/src/cloud/authoritativeCommandClient.ts'
    const db = await import(dbPath) as typeof import('../src/db.js')
    const client = await import(clientPath) as typeof import('../src/cloud/authoritativeCommandClient.js')
    return { snapshot: await db.exportLocalSnapshot(), pending: client.listAccountPendingOperations(account),
      records: await db.readCommandInteractions(account), locator: client.readAccountDraft(account, 'stop-following:consumer-stop-job'),
      nativeIdb: Object.prototype.toString.call(indexedDB), nativeLocks: Object.prototype.toString.call(navigator.locks) }
  }, account)
}
function business(value: Awaited<ReturnType<typeof state>>['snapshot']) {
  return Object.fromEntries((['opportunities', 'actions', 'processes', 'processEvents', 'timeline', 'scheduleNodes'] as const)
    .map(key => [key, [...(value.data[key] ?? [])].sort((a, b) => a.id.localeCompare(b.id))]))
}
test(largeConsumerCase, async ({ page, context, browserName }) => {
  const source = verifyLargeConsumerSource(), root = process.env.TA_CONSUMER_LARGE_EVIDENCE
  expect(root).toBeTruthy()
  const directory = join(root!, largeConsumerCase); await mkdir(directory)
  const report: Record<string, unknown> = { contract: 'consumer-large-pg-refusal-v1', label: largeConsumerCase,
    sourceCommit: source.commit, sourceTree: source.tree, prHead: source.prHeadSha, browserName,
    status: 'RUNNING', mountedConsumer: false, uiCreatedCommands: false, actualBrowser: true,
    priorReservationInserted: false, allocatorUsed: false, largePositiveCertified: false,
    durableV2Admission: true, clockMocked: false, explicitRecoveryCalls: 0,
    boundary: 'full AppV8; synthetic owner/pool/enrollment; real API/public PostgREST/PG; missing prior reservation refusal only' }
  await writeFile(join(directory, 'result.json'), JSON.stringify(report, null, 2) + '\n', { flag: 'wx' })
  let h: Harness | undefined, primary: unknown
  const pageErrors: string[] = []
  page.on('pageerror', error => pageErrors.push(['Error', 'TypeError', 'RangeError', 'SyntaxError', 'SecurityError'].includes(error.name) ? error.name : 'OtherError'))
  try {
    report.phase = 'fixture-setup'
    const { consumerLargeHttpFixture } = await import('../tests/sql/consumer-large-pg-http-fixture.mjs')
    h = await consumerLargeHttpFixture(directory, browserOrigin)
    const guard = await guardMockApplicationRequests(context)
    expect(BACKEND).toBe('https://todayaction-backend.invalid')
    await context.addInitScript(installConsumerBrowserBootstrap, { origin: browserOrigin,
      authKey: AUTH_KEY, session: session(h.account, h.accessToken) })
    await context.route(`${BACKEND}/**`, async route => {
      const request = route.request(), url = new URL(request.url()), raw = request.postDataBuffer()
      try {
        const response = await fetch(h!.origin + url.pathname + url.search, { method: request.method(),
          headers: await request.allHeaders(), body: raw ? Uint8Array.from(raw) : undefined })
        await route.fulfill({ status: response.status, headers: Object.fromEntries(response.headers), body: Buffer.from(await response.arrayBuffer()) })
      } catch { await route.abort('failed') }
    })
    report.phase = 'mount-full-consumer'
    await page.goto('/pjsdas/today')
    await expect(page.locator('[data-action-id="consumer-task"] .tsui-done-action')).toBeEnabled()
    const initial = await state(page, h.account), serverBefore = await h.current()
    expect(initial.nativeIdb).toBe('[object IDBFactory]'); expect(initial.nativeLocks).toBe('[object LockManager]')
    expect(initial.pending).toEqual([]); expect(initial.records).toEqual([]); expect(initial.locator).toBe('')
    expect(initial.snapshot.data.actions).toHaveLength(2100); expect(serverBefore.revision).toBe(0)
    expect(business(initial.snapshot)).toEqual(business(serverBefore.snapshot)); expect(await h.ledger()).toEqual([])
    expect(Object.values(h.initialInventory).every(value => value === 0)).toBe(true)
    report.mountedConsumer = true; report.initialBusinessOnly = true; report.actionCount = 2100
    await page.locator('.tsui-primary-nav').getByRole('button', { name: '岗位库', exact: true }).click()
    await page.locator('[data-job-filter="all"]').click()
    await page.locator('.tsui-job-open[data-opportunity-id="consumer-stop-job"]').click()
    await expect(page).toHaveURL(/\/pjsdas\/library\/consumer-stop-job$/)
    await expect(page.getByRole('button', { name: '不再跟进', exact: true })).toBeEnabled()
    expect(writes(h)).toEqual([]); expect(await h.ledger()).toEqual([])
    report.phase = 'ui-large-command-actual-sql-refusal'
    await page.getByRole('button', { name: '不再跟进', exact: true }).click()
    await expect.poll(() => writes(h!).filter(request => request.actualPriorReservationRefusal).length).toBeGreaterThan(0)
    await expect(page.getByRole('button', { name: '核对原操作', exact: true })).toBeEnabled()
    const rejected = await state(page, h.account), ref = JSON.parse(rejected.locator), originalId = ref.commandId
    expect(ref).toEqual({ version: 1, opportunityId: 'consumer-stop-job', commandId: originalId })
    expect(typeof originalId).toBe('string'); expect(originalId.length).toBeGreaterThan(0)
    report.uiCreatedCommands = true; report.commandIdHash = sha(originalId)
    const assertOriginalRefusal = async () => {
      const local = await state(page, h!.account)
      expect(JSON.parse(local.locator)).toEqual(ref)
      expect(local.pending).toHaveLength(1)
      expect(local.pending[0]).toMatchObject({ action: 'command', commandId: originalId,
        command: { type: 'domain', value: { commandId: originalId, kind: 'abandon_opportunity', opportunityId: 'consumer-stop-job' } } })
      expect(local.records.some(record => record.state === 'confirmed')).toBe(false)
      expect(business(local.snapshot)).toEqual(business(initial.snapshot))
      expect(await h!.ledger()).toEqual([]); expect(await h!.current()).toEqual(serverBefore)
      expect(writes(h!).length).toBeGreaterThan(0)
      expect(writes(h!).every(request => request.action === 'command' && request.commandId === originalId)).toBe(true)
      expect(new Set(writes(h!).map(request => request.requestSha256)).size).toBe(1)
      await expect(page.getByRole('button', { name: '撤销不再跟进', exact: true })).toHaveCount(0)
      await expect(page.getByText('已不再跟进。历史和招聘方流程保留，未向外部撤回申请。', { exact: true })).toHaveCount(0)
    }
    await assertOriginalRefusal()
    report.phase = 'explicit-original-check'
    const count = writes(h).length
    await page.getByRole('button', { name: '核对原操作', exact: true }).click()
    await expect.poll(() => writes(h!).filter(request => request.actualPriorReservationRefusal).length).toBeGreaterThan(count)
    await expect(page.getByRole('button', { name: '核对原操作', exact: true })).toBeEnabled()
    await assertOriginalRefusal(); report.repeatedClickSameIdentity = true
    report.phase = 'reload-retains-original-refusal'
    const receiptBefore = h.requests.filter(request => request.action === 'receipt').length
    await page.reload()
    await expect(page.getByRole('button', { name: '核对原操作', exact: true })).toBeEnabled()
    await expect.poll(() => h!.requests.filter(request => request.action === 'receipt' && request.status === 200).length).toBeGreaterThan(receiptBefore)
    await assertOriginalRefusal(); report.reloadOriginalIdentity = true
    report.phase = 'navigation-dismissal-history'
    await page.locator('.tsui-primary-nav').getByRole('button', { name: '岗位库', exact: true }).click()
    await expect(page).toHaveURL(/\/pjsdas\/library$/)
    await page.goBack()
    await expect(page).toHaveURL(/\/pjsdas\/library\/consumer-stop-job$/)
    await expect(page.getByRole('button', { name: '核对原操作', exact: true })).toBeEnabled()
    await assertOriginalRefusal(); report.backNavigationOriginalIdentity = true
    report.noFalseSuccessOrUndo = true
    // Quiesce real browser activity before reading final counters/cleanup.
    await page.close()
    report.resourceProof = await h.assertNoAllocation()
    expect(await h.current()).toEqual(serverBefore); expect(await h.ledger()).toEqual([])
    report.noBusinessWrite = true
    expect(writes(h).every(request => request.status === 403 && request.actualPriorReservationRefusal)).toBe(true)
    expect(writes(h).every(request => request.commandId === originalId)).toBe(true)
    guard.assertNoUnexpectedRequests(); expect(context.serviceWorkers()).toEqual([]); expect(pageErrors).toEqual([])
    expect(h.errors).toEqual([]); report.status = 'PASS'
  } catch (error) { primary = error; report.status = 'FAIL'; report.error = safeError(error); throw error }
  finally {
    const failures: unknown[] = []
    for (const close of [...context.pages().map(owned => async () => { await owned.close() }),
      async () => { if (h) { await h.close(); report.httpBridgeClosed = true } }, async () => { verifyLargeConsumerSource() }]) {
      try { await close() } catch (error) { failures.push(error) }
    }
    if (failures.length) { report.status = 'FAIL'; report.cleanupErrors = failures.map(safeError) }
    if (h) { report.transport = h.safeRequests(); report.transportErrors = h.errors }
    report.pageErrors = pageErrors
    await writeFile(join(directory, 'result.json'), JSON.stringify(report, null, 2) + '\n')
    if (failures.length) throw new AggregateError([...(primary ? [primary] : []), ...failures], 'Large consumer case/cleanup/source verification failed')
  }
})
