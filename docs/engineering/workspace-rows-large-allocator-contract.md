# Private large allocator — default-off synthetic candidate

Base: `4ce14933526940d55bd18facf1431dca31911dbf`, tree
`6493f19427074b69f0ef87adc4ffd82ef7a72c9b` (Draft PR 307).

## What this increment does

`tests/sql/candidates/workspace-rows-large-allocator.sql` adds one private
fixture-owner gate and one **security-invoker, owner-only** function. It creates
no gate/policy rows and grants no permissions. An absent gate or the explicit
`enabled=false` default refuses admission. This SQL is not in the production
migration chain and is not installed by any application or existing fixture.

The only new operation is an atomic original reservation mint plus the existing
`large_v2_intent_admit`. Every call requires explicit trusted reserved bytes,
an **absolute** expiry and the existing pool generation. There are no default
quotas, TTL, automatic policy inference, extra capacity or relative expiry.
Those inputs belong to a trusted database owner, **not browser/MCP request
parameters**. The canonical pool still bounds command, owner and global bytes.
Its present `rpc-local-v1` generation remains unchanged; this code does not
invent a new generation or restart/enrollment protocol.

No runtime factory, service-role credential, public RPC, schema exposure or
`SECURITY DEFINER` path is added. `PUBLIC`, `anon`, `authenticated` and
`service_role` receive no execution permission on the new function and no table
permission on its control. The checked-in candidate changes no existing
function body, ACL or RLS setting. Existing public admission continues to
require an original pre-reservation.

## Atomicity, original identity and locks

The new entry uses:

```
private gate SHARE -> original authority/grant -> pool -> owner/reservation
 -> transaction advisory key(userId, commandId) -> original head
 -> original intent/receipt recheck -> reservation mint -> original v2 admit
```

The subordinate advisory key can cause only extra serialization on a hash
collision; it is not an authority or uniqueness proof. Canonical row locks,
immutable original identity and unique keys remain authoritative. Existing
writers never acquire the new gate or advisory key, so no inverse edge is
introduced into their lock order. Gate configuration is a separate explicit
owner operation, not a policy update nested inside admission or reclaim.

After lock waits, an existing intent first goes through the original v2 reader
to recheck its immutable authority and original receipt/terminal status. Without
an intent, the original ledger is read before any legacy-partial-stage refusal,
so a retained committed legacy stage cannot hide its receipt. A prior intent returns its original stage, encoded
bytes and reservation, ignoring any proposed replacement allocation arguments.
A terminal intent stays terminal. A command already committed without a staged
intent returns the original outcome/revision signal without minting a stage or
resource allocation; the original authorized audit reader still supplies the
receipt/Undo. Canonical `rpc_lock` can initialize an enrolled owner's zero-byte
counter row while resolving such a receipt. This is **not** a claim of zero
metadata writes or an implicit enrollment.

A pre-existing unadmitted document reservation can only be reused with identical
owner, workspace, bytes and precise `timestamptz` expiry. Its original microsecond
precision is retained; the existing resource ledger independently uses the
canonical floored millisecond representation. No original expiry/bytes is
updated. All existing v2 base, binding, transport, digest and resource checks
still run. There is no exception handler, nested transaction, partial commit or
fallback mint: any rejection or backend rollback removes the new reservation,
intent, initial charge and counter changes together. Temporary admission
capacity uses original `PT503`; cumulative representation exhaustion uses
original v2 `PT507`, not an invented replacement error contract.

The allocator never enrolls users, changes pool limits, enlarges reservations,
reclaims data, creates a new attempt, deletes receipt/intent fences or renews
expiry after uncertainty. All accounting remains the existing **logical field**
accounting, not a physical RAM/disk/WAL guarantee.

## Tests and exact limits

Five new files and one explicit source-catalog registration:

- `tests/sql/candidates/workspace-rows-large-allocator.sql` — private candidate;
- `tests/sql/workspace-rows-large-allocator-check.mjs` — serial SQL mechanism
  checks and optional actual PostgreSQL concurrent/rollback cases;
- `tests/workspaceRowsLargeAllocator.test.ts` — nine source-boundary/catalog/CI unit checks;
- `.github/workflows/workspace-rows-large-allocator.yml` — separate isolated
  PostgreSQL 17 PR-only mechanism gate (no host port publication or persisted
  checkout credential) with sanitized evidence and cleanup;
- this contract;
- `tests/fixtures/workspace-rows-history/composition.json` — the **only existing
  file changed**: one `acceptedAdditionalCatalog` entry pins the new reviewed
  candidate SHA-256. No historical hash, checker or catalog-set check changes.

The SQL runner verifies source before work and after cleanup through the
existing complete frozen source manifest. It installs the unchanged candidate
chain in a disposable database, compares all pre-existing function bodies and
ACL/RLS catalogs, and checks a rolled-back candidate install. Native mode
requires existing fixture roles, PostgreSQL 17, actual server-side loopback and
an explicit synthetic validation marker. It creates/drops only its uniquely
named database; it does not create roles, alter server settings, start a paid
service or access external data. The test-only gate, enrollment, explicit
16-KiB command / 32-KiB owner / 1-MiB pool arithmetic and temporary negative-case
pool setting are disposable **synthetic fixtures, not product policy**.

The runner covers default-off refusal, actual service-role denial, absent
scope, revoked grants, malformed explicit policy, atomic validation failures,
command/owner/global capacity errors, initial-representation exhaustion, exact
stored intent JSON byte length/hash and allocation/chunk/owner/reservation/pool
charge increments, exact
original replay and prior-reservation reuse, microsecond expiry preservation,
terminal replay and receipt-before-mint even with a retained committed legacy stage. It also
checks an actual elapsed expiry without renewal, a second unchanged terminal
replay, and original service-role public recovery while the allocator is OFF. Native-only cases observe real
PostgreSQL lock waits for duplicate admission, owner-capacity competition,
grant revocation and an ordinary writer committing the original receipt. They
also check transaction rollback and backend termination. PGlite explicitly
marks all six native concurrency/backend-loss cases `NOT_RUN`. The fixed
27-case matrix is initialized as `NOT_RUN`, advances only in declared order, and
retains the first failed case and every unrun successor in sanitized evidence.

**Observed locally on 2026-11-01:**

| Check | Observed result |
| --- | --- |
| New + adjacent source contract units | PASS, 39 tests / 2 files |
| Full existing unit suite plus new source checks | PASS, 5,457 tests / 407 files (private `TMPDIR`) |
| TypeScript `tsc -b` | PASS |
| JavaScript syntax check | PASS |
| PGlite candidate SQL execution | NOT_RUN — locked SQL test dependencies unavailable |
| Native PostgreSQL candidate SQL execution/concurrency | NOT_RUN — no native PG/PostgREST/container executable in this cloud workspace |
| Existing composition-source gate | FAIL on **both** this checkout and untouched base, detailed below |
| New allocator in CI | NOT_RUN locally; new isolated PR workflow is source-wired, awaiting publication and actual CI |
| Browser → runtime → automatic allocator → real PG | NOT_RUN / no such authorized runtime path added |

Dependency attempt evidence: `npm ci --prefix tests/sql --cache
../ta-npm-cache --offline --ignore-scripts --no-audit --no-fund` returned
`ENOTCACHED`; the same locked install without offline mode (zero retries,
15-second fetch timeout) returned explicit HTTP **403 Forbidden** for the
registry's `xtend-4.0.2.tgz`. That installation path was stopped, not retried
through another origin or bypassed. Existing already-installed root dependencies
were reused for units/types; no fresh-install success is claimed.

The unchanged composition command
`node scripts/validation/workspace-rows-integration-source-contract.mjs`
fails at `.github/workflows/todayaction-ui.yml` on both the new checkout and a
clean independent checkout at the exact base. Actual SHA-256:
`451eeb35b6318575ad78831cf135cbb3bb6cd505f583be8419872df3b5cc1236`;
manifest expected:
`09548accf3204c2d15e93698ef4f26a40f92ac5c6f4a8550fbd93011aff1765f`.
The combined independent review also found that the new allocator candidate was
initially missing from `acceptedAdditionalCatalog`; that was a **new regression**,
not part of the baseline failure. It is repaired by the explicit new-entry hash,
with an independent catalog-set/hash unit that fails on a missing, unreviewed
or tampered entry. No prior provenance hash was loosened or silently refreshed.
This retained baseline
failure must be reviewed separately; units are not a substitute for it.

## Exact-source execution handoff

The new PR-only workflow performs this sequence automatically after publication.
It has only `contents: read`, no production secret, deployment step, public RPC
activation or automatic retry. Its service is a disposable existing GitHub
Actions PostgreSQL 17 test resource, not a new hosted or paid product service.
Its separate job preserves the existing recovery job and 10-minute cap.
YAML parsing and every shell run block passed local syntax checks; that is not
container/native execution evidence.

Run in the already-authorized isolated CI PostgreSQL service, **inside that
service's network namespace**, with the existing locked `tests/sql` dependencies
and Node runtime. The server-side loopback guard deliberately rejects a hosted
production database or a Docker host-port connection. Preserve the existing
10-second statement limit; there is no retry/filter/tail-only selector.

```sh
# Before copying the frozen source into the existing isolated service:
export TA_V2_SOURCE_COMMIT="$(git rev-parse HEAD)"
export TA_V2_SOURCE_TREE="$(git rev-parse 'HEAD^{tree}')"
# TA_V2_PR_HEAD_SHA is the actual pull-request head, when in PR CI.
node tests/sql/workspace-rows-durable-v2-source.mjs \
  --manifest "$EVIDENCE/source-manifest.json" > "$EVIDENCE/manifest-sha256.txt"

# Inside the service, using copied source and that exact manifest:
export TA_V2_SOURCE_MANIFEST="$EVIDENCE/source-manifest.json"
export TA_V2_SOURCE_MANIFEST_SHA256="$(cat "$EVIDENCE/manifest-sha256.txt")"
export TA_ALLOCATOR_VALIDATION_WINDOW=synthetic-owned-fixture
export TA_ALLOCATOR_RESULT="$EVIDENCE/allocator-result.json"
# TA_ROW_DATABASE_URL must be the existing synthetic fixture URL:
# postgres://postgres:<existing-fixture-password>@127.0.0.1:<port>/postgres
node tests/sql/workspace-rows-large-allocator-check.mjs --postgres
```

Without `--postgres`, the same source-bound runner uses the locked PGlite
package and explicitly does not certify native races. Only the source manifest
and sanitized result JSON are publication evidence; do not upload raw private
logs, ambient environment, credentials or database directories. All errors,
first failures, unrun cases and cleanup failures must remain visible.

## Still open before any real activation

This is a reviewable **mechanism**, not an end-to-end product allocator. The
current gateway is service-role based and cannot call this owner-only function.
Connecting it by exposing the function, widening role grants or installing an
owner credential would change the authority boundary and is not this task.
A separate approved trusted-policy/admission component must define who owns
policy, its fixed limits/absolute expiry, its authenticated request binding and
its least-privilege execution boundary. No values are guessed here.

Real SQL verification, final exact-head CI, reclamation-overlay compatibility,
large rendered UI → actual API → real PG → reload/original Undo, hosted fallback,
full durable-v2/full-pair compatibility, concurrent controlled activation,
physical storage limits and production migration/ACL review remain open. The
ordinary Stop-following UI/PG evidence already present in the base is not
repeated or relabeled as large-operation acceptance.
