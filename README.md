# TodayAction

**TodayAction，原 PJSDAS**

TodayAction currently supports an AI-assisted job-search decision and action workspace, with a longer-term direction toward daily task management. It is not primarily an application tracker. Its purpose is to turn opportunities, recruiting-process changes, deadlines, application constraints, trusted source updates, and available time into a small set of explainable next decisions and actions.

> **The system should help answer one question within 30 seconds: _What should I do next for my job search?_**

Internal names such as the `pjsdas` repository, `PJSDAS_*` environment variables, storage keys, schema and MCP protocol identities remain stable for compatibility. Historical receipts and releases retain their original names. The rebrand adds installation metadata; it does not add native iOS or offline capabilities.

## Brand migration evidence

Current engineering progress and exact deployment receipts are in [the brand STATUS](docs/todayaction-brand-v1/STATUS.yaml). [External/physical-device gates](docs/todayaction-brand-v1/EXTERNAL_GATES.md) are recorded separately; repository assets and headless checks do not certify existing iPhone installations, provider listings or legal clearance.

## Release status

**Current formal release: `v1.0.1`**  
**Current engineering milestone: `v1.10`**

The public product release uses Semantic Versioning. Historical `v1.9` / `v1.10` labels in design and hardening documents are engineering milestones, not earlier public releases. The authenticated MCP gateway runtime is versioned independently and currently remains `1.9.0-alpha.1`.

The `v1.0.1` Git tag identifies its production-verified release commit. Earlier release tags, including `v1.0.0`, remain pinned to their original verified commits as `main` continues to advance.

See [`docs/RELEASE_POLICY.md`](docs/RELEASE_POLICY.md) for the permanent mapping between product version, package version, Git tag, gateway runtime, exact deployed commit identity, and GitHub platform release immutability.

## Owner-approved next development package

The next scoped product direction is [TodayAction Consumer Convergence v1](docs/TODAYACTION_CONSUMER_CONVERGENCE_V1.md), approved on 2026-10-07. It is the canonical implementation plan for Intake/Discovery, job-library naming and queries, and the Opportunity / Action / Schedule boundary. The existing eight job-library queries remain, with 新发现 added; manual job creation uses the global ＋.

This is an approved plan, not a claim that its runtime changes are shipped. Its first implementation batch is business semantics: saving a job creates no implicit application Action or Schedule event. Models return candidate facts; existing domain commands and authoritative writes own mutations. The current documentation PR performs no product implementation or deployment. Continue the current affected runtime writer before starting a new one.

The new plan supersedes conflicting historical Discovery/scoring and deadline-to-Schedule product requirements while preserving the authority, security, audit, idempotency and release contracts below.

## Product surface

The owner's 2026-10-18 amendment retires preparation and preparation-related tasks throughout the product. Application planning, recruiting facts, and actual interview/test appointments remain supported. Historical data and guarded Undo remain intact. See [retirement scope and evidence](docs/PREPARATION_RETIREMENT_EVIDENCE.md).

TodayAction has three primary entries:

- **Today / 今天** — browse the complete set of daily actions and upcoming recruiting nodes.
- **Jobs / 岗位库** — browse jobs, inspect their full context, and open contextual actions.
- **Schedule / 日程** — browse the complete recruiting-node stream and its exact time/state context.

Decisions, read-only history and the following settings remain contextual secondary surfaces:

- **Settings** — account/automation, Discovery Profile, connected migration, backup/recovery, and language.

Manual progress/process capture remains available as a fallback, but routine fact capture is expected to move through AI or trusted automation.

## Product architecture

TodayAction follows one boundary throughout the system:

> **AI may read, explain, interpret, and execute bounded explicit commands. TodayAction owns authorization, durable state, policy, identity, validation, reconciliation, and mutation semantics.**

Core durable concepts include:

- **Opportunity / Job Posting** — canonical job identity plus source evidence;
- **Process / Process Event** — effective recruiting state and dated real-world facts;
- **Action** — concrete next moves;
- **Legacy Prep** — retained archival records only; preparation features and related tasks are retired;
- **Application Group** — explicit shared-quota or shared-preference constraints;
- **Discovery Profile / Discovery Run** — durable search preferences and auditable discovery history;
- **Timeline / ChangeSet** — factual history and normalized review/apply protocol;
- **Ingestion Ledger / Source Registry / Coverage** — trusted-source accounting and health.

TodayAction is deterministic after interpretation. Jobs and actions are ordered only by actual applicable deadlines, unknown dates last, with stable identity ties. Fixed events retain their own event times. Fit/value scores, weights, recommendation thresholds and portfolio scoring are retired. Identity verification, source evidence, capacity, real company quotas, reconciliation and durable writes remain product-owned. See [the deadline-only policy](docs/DEADLINE_ONLY_POLICY.md) for legacy compatibility.

## Job discovery and trusted ingestion

Interactive MCP tools do not perform arbitrary job-web discovery. Background Discovery may find candidates, but TodayAction independently fetches and verifies each submitted public source URL before source facts can create or refresh an Opportunity.

```text
Discovery Profile
→ AI public-web search / trusted monitor
→ candidate evidence
→ independent source fetch / verification
→ identity + quality gate
→ canonical Opportunity / source update / filtered / duplicate / unresolved
→ Ingestion Ledger + Coverage
→ current connected authority
→ local IndexedDB cache / working copy
```

Trusted Monitor and recruiting Gmail ingestion are intentionally narrow:

- every submitted source record must be accounted for;
- ambiguous company/role identity fails closed;
- tracking-only URL variants merge;
- repeated runs are idempotent;
- Drive writes require exact workspace-version conflict protection;
- trusted ingestion cannot silently change Decision Rules, durable preferences, destructive state, or ambiguous identity.

Explicit, exact-target, low-risk P1 commands are represented as bounded Domain Commands. Ambiguous P2 intent is clarified in the AI conversation. Governed P3 changes remain review/approval operations, and P4 automation requires explicit source/client capability grants.

## Storage and sync

TodayAction supports two explicit authority modes:

- **Local mode** — IndexedDB is authoritative and remote AI/background writers are not the durable state owner.
- **Connected mode** — a transactional Supabase/PostgreSQL workspace is authoritative; IndexedDB is the local working copy/offline cache and Google Drive is backup/export/portability storage.

The current owner-controlled production deployment is already on the transactional Supabase/PostgreSQL workspace authority with owner-only allowlist access. `https://todayaction.com` is the canonical Web/API origin. Google Drive is backup/export/portability storage, and the legacy GitHub Pages origin remains a bounded migration/recovery origin.

Workspace snapshots are validated before restore or migration. SHA-256 fingerprints participate in conflict detection and migration verification. Divergent non-empty Local/Drive states fail closed rather than using last-write-wins.

Older spreadsheets are initialization/recovery material, not the live source of truth.

## AI / MCP gateway

Consumer plugin handover, reproducible candidate packaging and remaining activation/installation gates are tracked in [consumer plugin delivery](docs/consumer-management/plugin-delivery.md). Current bounded contracts are [batch 1](docs/consumer-management/batch-1.md), [business v7](docs/consumer-management/business-v7.md), [planning v4](docs/management/planning-v4.md) and [discovery profile v5](docs/management/discovery-profile-v5.md). Source support does not mean consumer access is enabled.

The authenticated MCP gateway exposes bounded semantic reads and narrowly scoped tools for:

- Today planning;
- Jobs and rich source-backed facts;
- Pipeline;
- Factual application-group quotas and candidates in deadline order;
- Prep Graph;
- Discovery Context;
- Coverage / source health;
- Workspace Integrity;
- bounded trusted Monitor and Gmail ingestion;
- bounded explicit user Domain Commands after transactional authority activation.

Scoring and weighted decision policies are retired in authenticated MCP surface v8.
The compatibility tools `get_decision_rules`, `get_opportunity_assessment` and
`explain_priority` return `SCORING_RETIRED`. New job inputs need source facts and
actual deadlines, without rating fields. Historical snapshots remain readable.

The production auth boundary rejects anonymous MCP access. The release health contract also exposes a versioned release-tool surface so production can verify that required MCP capabilities are present without requiring a QA account or test secrets.

## Reliability and autonomous QA

The v1.10 engineering milestone adds an autonomous reliability harness intended to move routine QA out of the user's workflow:

- golden/synthetic workspace scenarios;
- reproducible seeded state-machine stress tests;
- adversarial ingestion matrices;
- Drive/sync/replay/concurrency fault injection;
- Chromium end-to-end critical journeys;
- workspace integrity and source-health audits;
- production self-test;
- exact frontend/backend Git commit binding;
- accountless production MCP release-tool-surface proof;
- backend-first GitHub Pages release gating.

The target development loop is:

```text
product change
→ automated regression / invariant / fault-injection checks
→ Chromium E2E
→ PR
→ exact production backend gate
→ Pages deploy
→ post-deploy Production Self-Test
```

A bug class that has appeared once should become a permanent regression case rather than repeatedly requiring manual discovery.

## Release process

A formal public release is created only after the exact same commit has passed:

1. dependency audit, unit/regression/reliability tests, and production build;
2. Browser E2E;
3. production backend deployment;
4. exact backend/frontend commit and capability/tool-surface verification;
5. anonymous authentication-boundary checks;
6. GitHub Pages deployment;
7. post-deploy Production Self-Test.

When `.github/release-plan.json` is explicitly armed, a successful Production Self-Test triggers the release publisher. The publisher creates a version-pinned Git tag and GitHub Release for the verified commit and refuses to move or reuse an existing tag. After a release is published, the plan is disarmed until the next intentional public release.

GitHub's platform-level **Immutable Releases** feature is a separate repository setting. It was not enabled before `v1.0.0`, so the v1.0.0 release is verified and version-pinned by PJSDAS policy but is not GitHub-platform-immutable. Future release immutability is tracked as optional supply-chain hardening rather than a product-development blocker.

## Development

```bash
npm ci
npm test
npm run build
npm run dev
```

Main implementation and architecture references include:

- [`docs/V1_10_AUTONOMOUS_RELIABILITY_HARNESS.md`](docs/V1_10_AUTONOMOUS_RELIABILITY_HARNESS.md)
- [`docs/V1_9_AUTONOMOUS_INGESTION_RECONCILIATION.md`](docs/V1_9_AUTONOMOUS_INGESTION_RECONCILIATION.md)
- [`docs/V1_9_PRE_RELEASE_HARDENING.md`](docs/V1_9_PRE_RELEASE_HARDENING.md)
- [`docs/V1_9_INPUT_SEMANTICS_HARDENING.md`](docs/V1_9_INPUT_SEMANTICS_HARDENING.md)
- [`docs/AI_BRIDGE_DESIGN.md`](docs/AI_BRIDGE_DESIGN.md)
- [`docs/RELEASE_POLICY.md`](docs/RELEASE_POLICY.md)
- [`docs/AI_OPERATED_PRODUCTION_V1.md`](docs/AI_OPERATED_PRODUCTION_V1.md)
- [`docs/PRODUCTION_TOPOLOGY_V1.md`](docs/PRODUCTION_TOPOLOGY_V1.md)


## Ultimate Usability development line

The next major product/usability package is registered under
[`docs/ultimate-usability-v1/README.md`](docs/ultimate-usability-v1/README.md).

Its frozen design refines the product toward a Today-first, automation-heavy, Mac/iPhone-coherent
experience while preserving the transactional authority, audit, idempotency, CAS, provenance, and
external-action safety boundaries defined by the AI-operated production architecture.


## Current post-closure reliability work

The completed Consumer-Grade Refoundation remains closed and its historical
`COMPLETE / STOPPED` status is not reopened. Subsequent dependency-safe
reliability and product-hardening work is governed by
[`docs/post-closure-reliability-v1/`](docs/post-closure-reliability-v1/README.md).

That package begins from the merged history/startup P0 repair and may continue
through bounded reliability audits without starting UU-08/UU-09, iPhone work,
release publication, broader permissions, external recruiting actions or another
product refoundation.

## 知识产权声明 | Intellectual Property Notice

**Copyright © 2026 Hongfei Hao. All Rights Reserved.**

本仓库公开用于作品展示、技术交流与学术研究，未采用开源许可证。公开展示不授予额外的使用权。

作者依法保留对其原创源代码、界面设计、视觉资产、交互设计的具体表达、技术文档及其他原创成果的全部相关权利。

除法律另有规定、GitHub 服务条款允许或已有有效授权外，未经作者事先书面许可，任何个人、团队、组织或企业，无论规模大小、是否营利，均不得：

- 复制、修改、移植、分发或重新包装上述受保护的成果。
- 通过人工或人工智能等方式，对上述成果进行实质性复制或复刻。
- 将上述成果全部或部分整合到其他产品、服务或商业项目中。
- 通过更换品牌、修改外观或重构代码等方式掩盖未经授权的复制和使用。

第三方内容的权利归原权利人所有，适用其各自的许可条款。作者欢迎交流与授权合作，并保留依法追究侵权责任的权利。

*我愿意公开自己的创造，也希望每一位创造者都能尊重他人为原创所付出的时间、思考与劳动。*

<details>
<summary>English · Public repository, no open-source license</summary>

This repository is public for demonstration, technical discussion and academic research. Publication grants no additional rights. Hongfei Hao reserves all rights to his original source code, interface designs, visual assets, creative expression of interactive features, technical documentation and other protected works.

Except as permitted by law, the GitHub Terms of Service or an existing valid license, individuals and organizations of any size, whether commercial or nonprofit, need the author’s prior written permission to copy, modify, port, distribute, repackage or substantially reproduce this work, including with AI tools, or to incorporate any part of it into another product, service or commercial project. Rebranding, visual changes or code refactoring do not excuse unauthorized copying or use.

Third-party materials remain subject to their respective licenses. The author welcomes inquiries about licensing and collaboration and reserves the right to pursue legal remedies for infringement.

</details>
