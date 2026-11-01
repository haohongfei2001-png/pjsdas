import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { largeConsumerCase, largeResourceTables, verifyLargeConsumerSource } from './consumer-large-pg-source.mjs'
import { safeError } from './workspace-rows-durable-v2-source.mjs'
export function verifyLargeConsumerResult(result, cleanup, source, browserExitCode) {
  assert.equal(browserExitCode, '0', 'The browser runner including teardown must pass')
  assert.equal(result.contract, 'consumer-large-pg-refusal-v1'); assert.equal(result.label, largeConsumerCase)
  assert.equal(result.status, 'PASS'); assert.equal(result.browserName, 'chromium')
  assert.equal(result.sourceCommit, source.commit); assert.equal(result.sourceTree, source.tree); assert.equal(result.prHead, source.prHeadSha)
  for (const key of ['actualBrowser', 'mountedConsumer', 'uiCreatedCommands', 'initialBusinessOnly', 'repeatedClickSameIdentity',
    'reloadOriginalIdentity', 'backNavigationOriginalIdentity', 'noBusinessWrite', 'noFalseSuccessOrUndo', 'httpBridgeClosed', 'durableV2Admission']) assert.equal(result[key], true, key)
  for (const key of ['priorReservationInserted', 'allocatorUsed', 'largePositiveCertified', 'clockMocked']) assert.equal(result[key], false, key)
  assert.equal(result.explicitRecoveryCalls, 0); assert.equal(result.actionCount, 2100)
  assert.equal(typeof result.commandIdHash, 'string'); assert(/^[a-f0-9]{64}$/.test(result.commandIdHash))
  assert.deepEqual(result.pageErrors, []); assert.deepEqual(result.transportErrors, [])
  const proof = result.resourceProof
  assert(proof && proof.controlsUnchanged === true && proof.ownerZeroAccounting === true)
  assert(Number.isSafeInteger(proof.sqlAdmissionRefusals) && proof.sqlAdmissionRefusals >= 2)
  assert(proof.resourceCounts); assert.deepEqual(Object.keys(proof.resourceCounts).sort(), [...largeResourceTables].sort())
  assert(Object.values(proof.resourceCounts).every(value => value === 0))
  const admissions = proof.rpc.filter(call => call.rpc === 'pjsdas_rows_v1_large_v2_intent_admit')
  assert.equal(admissions.length, proof.sqlAdmissionRefusals)
  assert(admissions.every(call => call.status === 403 && call.sqlstate === '42501'))
  assert(!proof.rpc.some(call => call.rpc === 'pjsdas_rows_v1_large_v2_attempt_begin'))
  const writes = result.transport.filter(request => ['command', 'undo'].includes(request.action))
  assert(writes.length >= 2)
  for (const request of writes) {
    assert.equal(request.path, '/api/workspace'); assert.equal(request.method, 'POST'); assert.equal(request.action, 'command')
    assert.equal(request.status, 403); assert.equal(request.authorizationMatched, true); assert.equal(request.originMatched, true)
    assert.equal(request.actualPriorReservationRefusal, true); assert.equal(request.commandIdHash, result.commandIdHash)
    assert.equal(typeof request.requestSha256, 'string'); assert(/^[a-f0-9]{64}$/.test(request.requestSha256))
  }
  assert.equal(new Set(writes.map(request => request.requestSha256)).size, 1, 'Repeated original command bytes must match')
  assert.equal(cleanup.contract, 'ta-native-owned-cleanup-v1'); assert.equal(cleanup.status, 'PASS')
  assert.equal(cleanup.databaseCreated, true); assert.equal(cleanup.authenticatorCreated, true)
  return { label: largeConsumerCase, status: 'PASS', cleanup: 'PASS', largePositiveCertified: false }
}
if (process.argv[1]?.endsWith('/consumer-large-pg-results.mjs')) {
  const directory = process.env.TA_CONSUMER_LARGE_EVIDENCE, browserExitCode = process.env.TA_CONSUMER_LARGE_BROWSER_EXIT_CODE
  let status = 'FAIL', cases = [], error
  try {
    const source = verifyLargeConsumerSource(), item = name => JSON.parse(readFileSync(join(directory, largeConsumerCase, name + '.json')))
    cases = [verifyLargeConsumerResult(item('result'), item('cleanup'), source, browserExitCode)]; status = 'PASS'
  } catch (caught) { error = safeError(caught); process.exitCode = 1 }
  writeFileSync(join(directory, 'gate-state.json'), JSON.stringify({ contract: 'consumer-large-pg-refusal-gate-v1', status, cases, error,
    browserExitCode: /^\d{1,3}$/.test(browserExitCode ?? '') ? Number(browserExitCode) : null, largePositiveCertified: false }, null, 2) + '\n')
}
