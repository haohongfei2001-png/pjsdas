# Large consumer UI → PostgreSQL gates

## This increment: refusal, not a positive allocator

The independent `consumer-large-pg-browser.yml` workflow runs one Chromium case,
with retries=0, against the existing isolated PostgreSQL 17/PostgREST fixture.
The ordinary four consumer cases and their workflow are unchanged.

The case loads the full AppV8 from 2,100 synthetic initial actions. A real Stop
click crosses the existing 2,000-effect staged boundary. Original UI command
identity, Origin, bearer, method and bytes reach the real API; its public
PostgREST call must reach SQL and receive `42501` for the missing complete-intent
reservation. UI recheck, reload, dismissal and Back navigation must keep the
same command identity, truthful unresolved state and no Undo/success claim.
No command/receipt/journal or reservation is seeded. The inherited fixture
explicitly seeds a synthetic pool/enrollment, which is NOT an allocator.
Every admission must leave business revision/ledger/facts and all eleven
large/resource inventories unchanged, with zero owner accounting and no
execution attempt. Existing intent reads may create an empty owner accounting
row; this is not a claim of absolutely zero database writes. HTTP/DB/process cleanup and exact source hashes are required.

A source/unit/discovery pass is NOT this browser case passing. A browser pass
establishes only **large UI fail-closed behavior without a prior reservation**.
It cannot establish successful allocation, forward commit, Undo, throughput,
physical storage limits, production readiness or a minute-long outage.

## Positive gate that remains open

A successful large-user-path gate must begin with no command reservation,
intent, prepared command or receipt. It must not intercept a pending admission
to call a privileged fixture owner, seed the future UI command ID, or replace
API responses. Required evidence:

1. The ordinary UI creates the only forward command ID. A real trusted server
   admission path obtains policy and performs atomic reservation + immutable
   intent admission, with one original expiry/bytes/generation.
2. That path is default off, enforces existing principal/owner/grant, generation,
   epoch, revision and command-payload bindings, and uses the original pool.
   Callers cannot request their own capacity, expiry or policy generation.
3. Concurrency/repeat requests allocate and charge once; denied capacity,
   malformed input, transaction rollback and backend loss leave no orphan mint.
   Receipt/terminal replay cannot renew or replace original allocations.
4. Full AppV8 Stop commits through real API/public PostgREST/PG with V5 receipt,
   >2,000 effects and actual delta-v1. Reload resolves the original receipt with
   no replacement write. UI Undo targets that same receipt and commits once.
   All unrelated recruiting facts/history are exactly retained.
5. Admission OFF after successful admission still permits original recovery.
   Real interruption/reload, duplicate clicks, navigation and competing tabs
   preserve identity and accurate UI. Exact accounting and cleanup are checked
   after forward, recovery and Undo. No capacity/time budget is silently raised.

The private owner-only allocator SQL candidate can prove its transaction
mechanism separately. An owner-injected UI fixture may be useful diagnostics,
but cannot satisfy item 1 and must not claim this positive gate.

## Minimal trusted-path design (proposal, not installed)

Keep application code free of a database-owner credential. A narrowly scoped
admission broker/RPC would select immutable policy from trusted server-side
configuration and call the atomic primitive. It must accept only the original
server-authorized identity/complete bytes, not caller-chosen quota/TTL. Granting
that broker or existing service role a mint capability is a real permission
change; wrapping it in SECURITY DEFINER does not make it permission-neutral.
A private candidate can be designed/tested now, but no production ACL, activation,
enrollment, migration, quota, service or deployment change is performed here.
