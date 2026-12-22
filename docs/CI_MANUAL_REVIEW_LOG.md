# Manual CI Review Log

Record weekly decisions for manual-first budget-mode CI.

Approved automation includes the low-cost CNC sync policy check on pull requests,
the scheduled dependency health watchdog, and `ci.yml` for pushes to `master`
and pull requests targeting `master` (PR #459). Heavy gates remain local-first
before merge.

The run audit classifies automation by workflow name and event, with a branch
check for `CI` pushes. It uses the PR's source branch in its report. The workflow
configuration defines the PR base filters and runner routing.

## Template

Date:
Reviewer:
Period reviewed:

- Unexpected automatic workflow runs observed: Yes/No
- Local gate policy followed: Yes/No
- Budget and throughput assessment: <brief summary>
- Decision: Continue manual-first budget mode / Start rollback
- Follow-up actions:

## Entries

Date: 2026-02-15
Reviewer: Codex autonomous loop
Period reviewed: 2026-02-15 bootstrap

- Unexpected automatic workflow runs observed: No
- Local gate policy followed: Yes
- Budget and throughput assessment: Manual-only mode is active and stable; local gates remain fast via cache.
- Decision: Continue manual-only
- Follow-up actions: Re-review in one week or sooner if CI budget posture changes.

Date: 2026-02-15
Reviewer: Codex autonomous loop
Period reviewed: post-merge cycle (#172 to #178)

- Unexpected automatic workflow runs observed: No
- Local gate policy followed: Yes
- Budget and throughput assessment: No new automatic Actions consumption; manual watchdog dispatch and local-gate-first policy remain effective.
- Decision: Continue manual-only
- Follow-up actions: Keep weekly review cadence and reassess rollback criteria when budget posture changes.

Date: 2026-02-15
Reviewer: Codex autonomous loop
Period reviewed: post-merge cycle (#179 to #187)

- Unexpected automatic workflow runs observed: No
- Local gate policy followed: Yes
- Budget and throughput assessment: Scoped audit (`ci:audit:manual --since 2026-02-15T15:11:32Z`) confirmed only manual dispatch events; budget controls remain effective.
- Decision: Continue manual-only
- Follow-up actions: Continue weekly audits using `ci:audit:manual` and reassess rollback criteria when budget posture changes.

Date: 2026-02-15
Reviewer: Codex autonomous loop
Period reviewed: post-merge cycle (#189 to #197)

- Unexpected automatic workflow runs observed: No
- Local gate policy followed: Yes
- Budget and throughput assessment: Scoped audit (`ci:audit:manual --since 2026-02-15T15:11:32Z`) analyzed 4 runs and observed only `workflow_dispatch` events.
- Decision: Continue manual-only
- Follow-up actions: Execute the next weekly review cycle under issue #198.

Date: 2026-02-15
Reviewer: Codex autonomous loop
Period reviewed: post-merge cycle (#197 to #199)

- Unexpected automatic workflow runs observed: No
- Local gate policy followed: Yes
- Budget and throughput assessment: Scoped audit (`ci:audit:manual --since 2026-02-15T16:46:26Z`) analyzed 1 run and observed only `workflow_dispatch` events.
- Decision: Continue manual-only
- Follow-up actions: Execute the next weekly review cycle under issue #200.

Date: 2026-02-15
Reviewer: Codex autonomous loop
Period reviewed: post-merge cycle (#199 to #203)

- Unexpected automatic workflow runs observed: No
- Local gate policy followed: Yes
- Budget and throughput assessment: Scoped audit (`ci:audit:manual --since 2026-02-15T16:50:29Z`) analyzed 2 runs and observed only `workflow_dispatch` events.
- Decision: Continue manual-only
- Follow-up actions: Execute the next weekly review cycle under issue #204.

Date: 2026-02-15
Reviewer: Codex autonomous loop
Period reviewed: post-merge cycle (#203 to #205)

- Unexpected automatic workflow runs observed: No
- Local gate policy followed: Yes
- Budget and throughput assessment: Scoped audit (`ci:audit:manual --since 2026-02-15T17:00:11Z`) analyzed 1 run and observed only `workflow_dispatch` events.
- Decision: Continue manual-only
- Follow-up actions: Execute the next weekly review cycle under issue #206.

Date: 2026-02-15
Reviewer: Codex autonomous loop
Period reviewed: post-merge cycle (#205 to #207)

- Unexpected automatic workflow runs observed: No
- Local gate policy followed: Yes
- Budget and throughput assessment: Scoped audit (`ci:audit:manual --since 2026-02-15T17:04:18Z`) analyzed 1 run and observed only `workflow_dispatch` events.
- Decision: Continue manual-only
- Follow-up actions: Execute the next weekly review cycle under issue #208.

Date: 2026-02-15
Reviewer: Codex autonomous loop
Period reviewed: post-merge cycle (#207 to #209)

- Unexpected automatic workflow runs observed: No
- Local gate policy followed: Yes
- Budget and throughput assessment: Scoped audit (`ci:audit:manual --since 2026-02-15T17:07:43Z`) analyzed 1 run and observed only `workflow_dispatch` events.
- Decision: Continue manual-only
- Follow-up actions: Execute the next weekly review cycle under issue #210.

Date: 2026-02-15
Reviewer: Codex autonomous loop
Period reviewed: post-merge cycle (#209 to #227)

- Unexpected automatic workflow runs observed: No
- Local gate policy followed: Yes
- Budget and throughput assessment: Scoped audit (`ci:audit:manual --since 2026-02-15T17:07:43Z --fail-on-unexpected`) analyzed 2 runs and observed only `workflow_dispatch` events.
- Decision: Continue manual-only
- Follow-up actions: Execute the next weekly review cycle under issue #230.

Date: 2026-02-15
Reviewer: Codex autonomous loop
Period reviewed: post-merge cycle (#227 to #232)

- Unexpected automatic workflow runs observed: No
- Local gate policy followed: Yes
- Budget and throughput assessment: Scoped audit (`ci:audit:manual --since 2026-02-15T21:31:02Z --fail-on-unexpected`) analyzed 0 runs and observed no unexpected events.
- Decision: Continue manual-only
- Follow-up actions: Execute the next weekly review cycle under issue #233.

Date: 2026-02-15
Reviewer: Codex autonomous loop
Period reviewed: post-merge cycle (#232 to #235)

- Unexpected automatic workflow runs observed: No
- Local gate policy followed: Yes
- Budget and throughput assessment: Scoped audit (`ci:audit:latest -- --fail-on-unexpected`) using checkpoint `2026-02-15T21:31:02Z` analyzed 0 runs and observed no unexpected events.
- Decision: Continue manual-only
- Follow-up actions: Execute the next weekly review cycle under issue #236.

Date: 2026-02-15
Reviewer: Codex autonomous loop
Period reviewed: post-merge cycle (#235 to #237)

- Unexpected automatic workflow runs observed: No
- Local gate policy followed: Yes
- Budget and throughput assessment: Scoped audit (`ci:audit:latest -- --fail-on-unexpected`) using checkpoint `2026-02-15T21:31:02Z` analyzed 0 runs and observed no unexpected events.
- Decision: Continue manual-only
- Follow-up actions: Execute the next weekly review cycle under issue #238.

Date: 2026-02-15
Reviewer: Codex autonomous loop
Period reviewed: post-merge cycle (#237 to #239)

- Unexpected automatic workflow runs observed: No
- Local gate policy followed: Yes
- Budget and throughput assessment: Scoped audit (`ci:audit:latest -- --fail-on-unexpected`) using checkpoint `2026-02-15T21:31:02Z` analyzed 0 runs and observed no unexpected events.
- Decision: Continue manual-only
- Follow-up actions: Execute the next weekly review cycle under issue #240.

Date: 2026-02-15
Reviewer: Codex autonomous loop
Period reviewed: post-merge cycle (#239 to #240)

- Unexpected automatic workflow runs observed: No
- Local gate policy followed: Yes
- Budget and throughput assessment: Scoped audit (`ci:audit:latest -- --fail-on-unexpected`) using checkpoint `2026-02-15T21:31:02Z` analyzed 0 runs and observed no unexpected events.
- Decision: Continue manual-only
- Follow-up actions: Execute the next weekly review cycle under issue #241.

Date: 2026-02-15
Reviewer: Codex autonomous loop
Period reviewed: post-merge cycle (#240 to #242)

- Unexpected automatic workflow runs observed: No
- Local gate policy followed: Yes
- Budget and throughput assessment: Scoped audit (`ci:audit:latest -- --fail-on-unexpected`) using checkpoint `2026-02-15T21:31:02Z` analyzed 0 runs and observed no unexpected events.
- Decision: Continue manual-only
- Follow-up actions: Execute the next weekly review cycle under issue #243.

Date: 2026-02-15
Reviewer: Codex autonomous loop
Period reviewed: post-merge cycle (#242 to #244)

- Unexpected automatic workflow runs observed: No
- Local gate policy followed: Yes
- Budget and throughput assessment: Scoped audit (`ci:audit:latest -- --fail-on-unexpected`) using checkpoint `2026-02-15T21:31:02Z` analyzed 0 runs and observed no unexpected events.
- Decision: Continue manual-only
- Follow-up actions: Execute the next weekly review cycle under issue #245.

Date: 2026-02-15
Reviewer: Codex autonomous loop
Period reviewed: post-merge cycle (#244 to #246)

- Unexpected automatic workflow runs observed: No
- Local gate policy followed: Yes
- Budget and throughput assessment: Scoped audit (`ci:audit:latest -- --fail-on-unexpected`) using checkpoint `2026-02-15T21:31:02Z` analyzed 0 runs and observed no unexpected events.
- Decision: Continue manual-only
- Follow-up actions: Execute the next weekly review cycle under issue #247.

Date: 2026-02-15
Reviewer: Codex autonomous loop
Period reviewed: post-merge cycle (#246 to #248)

- Unexpected automatic workflow runs observed: No
- Local gate policy followed: Yes
- Budget and throughput assessment: Scoped audit (`ci:audit:latest -- --fail-on-unexpected`) using checkpoint `2026-02-15T21:31:02Z` analyzed 0 runs and observed no unexpected events.
- Decision: Continue manual-only
- Follow-up actions: Execute the next weekly review cycle under issue #249.

Date: 2026-02-15
Reviewer: Codex autonomous loop
Period reviewed: post-merge cycle (#248 to #250)

- Unexpected automatic workflow runs observed: No
- Local gate policy followed: Yes
- Budget and throughput assessment: Scoped audit (`ci:audit:latest -- --fail-on-unexpected`) using checkpoint `2026-02-15T21:31:02Z` analyzed 0 runs and observed no unexpected events.
- Decision: Continue manual-only
- Follow-up actions: Execute the next weekly review cycle under issue #251.

Date: 2026-02-18
Reviewer: Codex autonomous loop
Period reviewed: post-merge cycle (#277 to #280)

- Unexpected automatic workflow runs observed: No
- Local gate policy followed: Yes
- Budget and throughput assessment: Scoped audit (`ci:audit:manual -- --since 2026-02-16T18:35:12Z --fail-on-unexpected`) passed after aligning audit allowlisted automation exceptions with the active policy (`pull_request` for `CNC Sync Policy`, `schedule` for `Dependency Health`).
- Decision: Continue manual-only
- Follow-up actions: Continue weekly scoped audits using the latest reviewed checkpoint.

Date: 2026-07-03
Reviewer: Codex autonomous loop
Period reviewed: maintenance dependency/policy round

- Unexpected automatic workflow runs observed: No
- Local gate policy followed: Yes
- Budget and throughput assessment: Scoped audit (`ci:audit:manual -- --since 2026-07-02T22:38:05Z --fail-on-unexpected`) observed no unexpected workflow events; local dependency and workflow policy checks were used, the CNC mobile contract gate timeout was reduced to the policy cap, and no extra GitHub Actions runs were required.
- Decision: Continue manual-only
- Follow-up actions: Keep using `ci:audit:latest`; checkpoint parsing now recognizes logged `ci:audit:manual -- --since ...` commands.

Date: 2026-07-03
Reviewer: Codex autonomous loop
Period reviewed: maintenance review loop after 2026-07-03T15:34:54Z

- Unexpected automatic workflow runs observed: No
- Local gate policy followed: Yes
- Budget and throughput assessment: Scoped audit (`ci:audit:latest -- --since 2026-07-03T15:34:54Z --fail-on-unexpected`) observed no unexpected workflow events; dependency and health inventory ran locally under Node 24 after the Node 26 engine guard correctly blocked install; no GitHub Actions runs were needed.
- Decision: Continue manual-only
- Follow-up actions: Keep treating `npm outdated` as inventory, keep Node 26 deferred until the SQLite runtime supports it, and continue local-first validation before merge.

Date: 2026-07-05
Reviewer: Codex autonomous loop
Period reviewed: maintenance dependency/runtime round

- Unexpected automatic workflow runs observed: No
- Local gate policy followed: Yes
- Budget and throughput assessment: Dependency and policy inventory ran locally; the only dependency change was the scoped `better-sqlite3` runtime update needed to validate Node 26 support, with no extra GitHub Actions runs required.
- Decision: Continue manual-only
- Follow-up actions: Keep TypeScript 6 and lint-staged 17 deferred to their major-upgrade tracks; continue treating `npm outdated` as inventory outside scoped maintenance fixes.

Date: 2026-07-06
Reviewer: Codex autonomous loop
Period reviewed: maintenance review loop after 2026-07-03T15:34:54Z

- Unexpected automatic workflow runs observed: No
- Local gate policy followed: Yes
- Budget and throughput assessment: Scoped audit (`ci:audit:latest -- --fail-on-unexpected`) using checkpoint `2026-07-03T15:34:54Z` analyzed 10 non-manual runs; all were allowlisted `CNC Sync Policy` pull request runs.
- Decision: Continue manual-first budget mode
- Follow-up actions: Configure `master` branch protection to require the `CNC Sync Policy / policy-check` status check; `ci:branch-protection:check -- --json` currently reports branch protection is not enabled.

Date: 2026-10-01
Reviewer: Codex maintenance review loop
Period reviewed: latest 50 workflow runs, sampled from 2026-08-21 onward

- Unexpected automatic workflow runs observed: No in the sampled runs
- Local gate policy followed: Yes; dependency/security inventory, lint, typecheck, all 1,331 CI tests, build, protocol/mobile contract checks, client consumer typecheck, and `validate:standard` passed locally.
- Budget and throughput assessment: The latest 50 sampled runs were all allowlisted: 44 `CNC Sync Policy` pull request runs and 6 scheduled `Dependency Health` runs. This bounded sample does not cover the full period since July. Generated client build caching is disabled because spec generation reads sibling app sources outside its package cache inputs.
- Decision: Continue manual-first budget mode
- Follow-up actions: Configure `master` branch protection to require the `CNC Sync Policy / policy-check` status check; branch protection remains absent.

Date: 2026-12-08
Reviewer: Codex maintenance review loop
Period reviewed: latest 50 workflow runs as of 2026-12-08T10:51:53Z, sampled from 2026-11-25 onward

- Unexpected automatic workflow runs observed: No in the sampled runs after aligning the audit with PR #459.
- Local gate policy followed: Yes. The audit helper tests and workflow policy check passed locally.
- Budget and throughput assessment: The stale allowlist flagged 19 approved `CI` runs. The corrected audit counted 18 `CI` pull request runs, one `CI` push to `master`, 29 `CNC Sync Policy` pull request runs, and two scheduled `Dependency Health` runs.
- Decision: Continue manual-first budget mode with the existing automated `CI` runs.
- Follow-up actions: Keep the audit allowlist in sync with approved workflow trigger changes.

Date: 2026-12-22
Reviewer: Codex maintenance review loop
Period reviewed: latest 50 workflow runs as of 2026-12-22T10:52:23Z

- Unexpected automatic workflow runs observed: No. `npm run ci:audit:manual -- --limit 50 --fail-on-unexpected` found 48 allowlisted automatic runs and two manual runs.
- Local gate policy followed: `npm run ci:policy:check` passed for all eight workflows. A local `false | tee /dev/null` fixture returned 0 under implicit `bash -e` and 1 under explicit `bash` with `pipefail`. The explicit shell returned 0 for `true | tee /dev/null`.
- Budget and throughput assessment: The dependency-health workflow keeps its existing schedule and manual trigger. No manual Actions run was dispatched for this change.
- Decision: Set `shell: bash` on the dependency check step so its failed npm command reaches the dashboard outcome and final failure gate while preserving log capture. [GitHub Actions shell behavior](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax#jobsjob_idstepsshell)
