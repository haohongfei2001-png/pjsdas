/** The new gate supplements the unchanged native and ordinary-consumer fences. */
import assert from 'node:assert/strict'
import { lstatSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { root, sha } from './workspace-rows-durable-v2-source.mjs'
import { verifyConsumerSource } from './consumer-pg-source.mjs'
export const largeConsumerCase = 'large-ui-no-prior-reservation-reload-original-refusal'
export const largeResourceTables = Object.freeze(['pjsdas_rows_candidate.large_command_intent', 'pjsdas_rows_candidate.large_command_attempt',
  'pjsdas_rows_candidate.large_stage', 'pjsdas_rows_candidate.large_effect', 'pjsdas_rows_candidate.large_document_reservation',
  'pjsdas_rows_candidate.large_document_bundle', 'pjsdas_rows_candidate.large_document_fragment',
  'ta_resource_reservations.reservation', 'ta_resource_reservations.allocation', 'ta_resource_reservations.chunk',
  'ta_resource_reservations.temporary_bytes'])
export const extraLargePaths = Object.freeze([
  'e2e/consumerLargePostgres.consumer-pg.ts', 'playwright.consumer-large-pg.config.mts',
  '.github/workflows/consumer-large-pg-browser.yml',
])
function checked(path, base) {
  let target = base
  for (const part of path.split('/')) { target = join(target, part); assert(!lstatSync(target).isSymbolicLink(), 'Large consumer source symlinks forbidden') }
  assert(lstatSync(target).isFile(), 'Large consumer source must be a file')
  return target
}
export function createLargeConsumerManifest(consumerManifestSha256, { base = root } = {}) {
  assert(/^[a-f0-9]{64}$/.test(consumerManifestSha256), 'Original consumer manifest digest required')
  return { contract: 'consumer-large-pg-source-v1', consumerManifestSha256,
    sha256: Object.fromEntries(extraLargePaths.map(path => [path, sha(readFileSync(checked(path, base)))])) }
}
export function verifyLargeConsumerManifest(manifest, digest, options) {
  assert.deepEqual(manifest, createLargeConsumerManifest(digest, options), 'Large consumer source changed')
  return manifest
}
export function verifyLargeConsumerSource() {
  const source = verifyConsumerSource(), env = process.env
  assert(env.TA_CONSUMER_LARGE_SOURCE_MANIFEST, 'Large consumer manifest required')
  const raw = readFileSync(env.TA_CONSUMER_LARGE_SOURCE_MANIFEST)
  assert.equal(sha(raw), env.TA_CONSUMER_LARGE_SOURCE_MANIFEST_SHA256, 'Large consumer manifest changed')
  verifyLargeConsumerManifest(JSON.parse(raw), env.TA_CONSUMER_SOURCE_MANIFEST_SHA256)
  return source
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  assert.equal(process.argv.length, 4); assert.equal(process.argv[2], '--manifest')
  verifyConsumerSource()
  const raw = JSON.stringify(createLargeConsumerManifest(process.env.TA_CONSUMER_SOURCE_MANIFEST_SHA256), null, 2) + '\n'
  writeFileSync(process.argv[3], raw, { flag: 'wx', mode: 0o600 }); console.log(sha(raw))
}
