import { afterEach, describe, expect, it } from 'vitest'
import { mkdtempSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { tmpdir } from 'node:os'
import { consumerLargePostgresWorkspace } from './fixtures/consumerLargePostgresWorkspace.js'
import { applyUserDomainCommand } from '../src/domainCommands.js'
import { diffReadableWorkspaceRows } from '../gateway/workspaceRowsCodec.js'
import { isUnreadJob } from '../src/jobReadState.js'
import { createLargeConsumerManifest, verifyLargeConsumerManifest, extraLargePaths, largeResourceTables, largeConsumerCase } from './sql/consumer-large-pg-source.mjs'
import { verifyLargeConsumerResult } from './sql/consumer-large-pg-results.mjs'
const owned: string[] = []
afterEach(() => { for (const path of owned.splice(0)) rmSync(path, { recursive: true, force: true }) })
function sample() {
  const source = { commit: 'a'.repeat(40), tree: 'b'.repeat(40), prHeadSha: 'c'.repeat(40) }
  const result = { contract: 'consumer-large-pg-refusal-v1', label: largeConsumerCase, sourceCommit: source.commit,
    sourceTree: source.tree, prHead: source.prHeadSha, status: 'PASS', browserName: 'chromium', actualBrowser: true,
    mountedConsumer: true, uiCreatedCommands: true, initialBusinessOnly: true, repeatedClickSameIdentity: true,
    reloadOriginalIdentity: true, backNavigationOriginalIdentity: true, noBusinessWrite: true, noFalseSuccessOrUndo: true,
    httpBridgeClosed: true, durableV2Admission: true, priorReservationInserted: false, allocatorUsed: false,
    largePositiveCertified: false, clockMocked: false, explicitRecoveryCalls: 0, actionCount: 2100, commandIdHash: 'd'.repeat(64),
    pageErrors: [], transportErrors: [], resourceProof: { controlsUnchanged: true, ownerZeroAccounting: true,
      sqlAdmissionRefusals: 2, resourceCounts: Object.fromEntries(largeResourceTables.map(table => [table, 0])),
      rpc: Array.from({ length: 2 }, () => ({ rpc: 'pjsdas_rows_v1_large_v2_intent_admit', status: 403, sqlstate: '42501' })) },
    transport: Array.from({ length: 2 }, () => ({ path: '/api/workspace', method: 'POST', action: 'command', status: 403,
      authorizationMatched: true, originMatched: true, actualPriorReservationRefusal: true, commandIdHash: 'd'.repeat(64), requestSha256: 'e'.repeat(64) })) }
  const cleanup = { contract: 'ta-native-owned-cleanup-v1', status: 'PASS', databaseCreated: true, authenticatorCreated: true }
  return { source, result, cleanup }
}
describe('large consumer UI missing-reservation boundary', () => {
  it('uses only initial business facts and really crosses the existing 2000-effect limit', () => {
    const initial = consumerLargePostgresWorkspace(new Date('2030-01-01T00:00:00.000Z')), pristine = structuredClone(initial)
    expect(initial.data.actions).toHaveLength(2100)
    expect(initial.data.opportunities.every(job => !isUnreadJob(job))).toBe(true)
    expect(initial.data.actions.filter(action => action.opportunityId === 'consumer-stop-job' && ['todo', 'doing'].includes(action.status))).toHaveLength(2097)
    const applied = applyUserDomainCommand(initial, { commandId: 'large-fixture-unit', kind: 'abandon_opportunity', opportunityId: 'consumer-stop-job' }, new Date('2030-01-01T00:01:00.000Z'))
    expect(applied.status).toBe('APPLIED')
    expect(diffReadableWorkspaceRows(initial, applied.snapshot).changes.length).toBeGreaterThan(2000)
    expect(initial).toEqual(pristine)
    expect(initial.data.timeline?.every(item => !item.commandId && !item.commandOperation)).toBe(true)
    expect(initial.data.semanticReceipts ?? []).toEqual([])
    for (const name of ['commands', 'pending', 'commandInteractions', 'projectionDeltas', 'locator', 'reservation']) expect(Object.hasOwn(initial.data, name)).toBe(false)
  })
  it('keeps actual API refusal, SQL proof, and original source fences; never mints or fabricates a response', () => {
    const fixture = readFileSync(new URL('./sql/consumer-large-pg-http-fixture.mjs', import.meta.url), 'utf8')
    expect(fixture).toContain("from './stop-following/owned-fixture.mjs'")
    expect(fixture).toContain("PJSDAS_WORKSPACE_ROWS_DURABLE_INTENT_ADMISSION: '1'")
    expect(fixture).toContain('res.writeHead(response.status, response.headers); res.end(response.rawBody)')
    expect(fixture).toContain('prior complete-intent reservation required')
    expect(fixture).toContain('large_v2_attempt_begin')
    expect(fixture).not.toMatch(/\.reserve\s*\(|insert\s+into|update\s+ta_resource|large_allocator_admit/i)
    const browser = readFileSync(new URL('../e2e/consumerLargePostgres.consumer-pg.ts', import.meta.url), 'utf8')
    for (const text of ["name: '不再跟进'", "name: '核对原操作'", 'await page.reload()', 'await page.goBack()', 'await h.assertNoAllocation()', 'request.commandId === originalId']) expect(browser).toContain(text)
    expect(browser).not.toMatch(/\.(?:stopFollowing|undoStopFollowing|inspectStopFollowing|confirmConnectedCommand|recoverPending)\s*\(/)
    const config = readFileSync(new URL('../playwright.consumer-large-pg.config.mts', import.meta.url), 'utf8')
    expect(config).toContain('retries: 0'); expect(config).toContain('mockCloudTestUse'); expect(config).toContain("serviceWorkers: 'block'")
  })
  it('pins all extra browser sources and rejects drift, digest rebinding and symlinks', () => {
    const base = mkdtempSync(join(tmpdir(), 'large-consumer-source-')); owned.push(base)
    for (const path of extraLargePaths) { mkdirSync(dirname(join(base, path)), { recursive: true }); writeFileSync(join(base, path), `synthetic:${path}`) }
    const digest = 'f'.repeat(64), manifest = createLargeConsumerManifest(digest, { base })
    expect(verifyLargeConsumerManifest(manifest, digest, { base })).toEqual(manifest)
    expect(() => verifyLargeConsumerManifest(manifest, 'e'.repeat(64), { base })).toThrow()
    const target = join(base, extraLargePaths[0]); writeFileSync(target, 'changed')
    expect(() => verifyLargeConsumerManifest(manifest, digest, { base })).toThrow()
    rmSync(target); symlinkSync(join(base, extraLargePaths[1]), target)
    expect(() => createLargeConsumerManifest(digest, { base })).toThrow(/symlinks/)
  })
  it('accepts only complete refusal evidence and never promotes it to positive allocator acceptance', () => {
    const { source, result, cleanup } = sample()
    expect(verifyLargeConsumerResult(result, cleanup, source, '0')).toEqual({ label: largeConsumerCase, status: 'PASS', cleanup: 'PASS', largePositiveCertified: false })
    for (const key of ['mountedConsumer', 'uiCreatedCommands', 'repeatedClickSameIdentity', 'reloadOriginalIdentity', 'noBusinessWrite', 'noFalseSuccessOrUndo', 'httpBridgeClosed']) {
      expect(() => verifyLargeConsumerResult({ ...result, [key]: false }, cleanup, source, '0')).toThrow()
    }
    for (const key of ['priorReservationInserted', 'allocatorUsed', 'largePositiveCertified']) {
      expect(() => verifyLargeConsumerResult({ ...result, [key]: true }, cleanup, source, '0')).toThrow()
    }
    for (const exit of ['1', '', undefined]) expect(() => verifyLargeConsumerResult(result, cleanup, source, exit)).toThrow()
    expect(() => verifyLargeConsumerResult(result, { ...cleanup, status: 'FAIL' }, source, '0')).toThrow()
    expect(() => verifyLargeConsumerResult(result, cleanup, { ...source, tree: 'e'.repeat(40) }, '0')).toThrow()
  })
  it('rejects a transport-only denial, missing accounting, fake SQL status, and attempted execution', () => {
    const { source, result, cleanup } = sample(), verify = (patch: object) => verifyLargeConsumerResult({ ...result, ...patch }, cleanup, source, '0')
    expect(() => verify({ transport: [] })).toThrow()
    expect(() => verify({ transport: result.transport.map(item => ({ ...item, commandIdHash: 'a'.repeat(64) })) })).toThrow()
    expect(() => verify({ transport: result.transport.map((item, index) => ({ ...item, requestSha256: (index ? 'a' : 'b').repeat(64) })) })).toThrow()
    expect(() => verify({ resourceProof: { ...result.resourceProof, resourceCounts: Object.fromEntries(Array.from({ length: 11 }, (_, index) => [String(index), 0])) } })).toThrow()
    expect(() => verify({ transport: result.transport.map(item => ({ ...item, status: 200 })) })).toThrow()
    expect(() => verify({ resourceProof: { ...result.resourceProof, sqlAdmissionRefusals: 0, rpc: [] } })).toThrow()
    expect(() => verify({ resourceProof: { ...result.resourceProof, resourceCounts: {} } })).toThrow()
    expect(() => verify({ resourceProof: { ...result.resourceProof, resourceCounts: { ...result.resourceProof.resourceCounts, [largeResourceTables[0]]: 1 } } })).toThrow()
    expect(() => verify({ resourceProof: { ...result.resourceProof, rpc: result.resourceProof.rpc.map(item => ({ ...item, sqlstate: 'PT503' })) } })).toThrow()
    expect(() => verify({ resourceProof: { ...result.resourceProof, rpc: [...result.resourceProof.rpc, { rpc: 'pjsdas_rows_v1_large_v2_attempt_begin', status: 200 }] } })).toThrow()
  })
})
