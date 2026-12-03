# ChatOps — Engineering Control Tower (2026-12-03)

**Repository audit baseline:** `main` commit `44a8c259`; PR #1 merged on 2026-11-26 with .NET 10 WPF frontend. Current default branch contains **only** `ChatOps/` plus `.gitignore`. No TypeScript backend, Python Endpoint, Python Diagnosis/Learning or GitHub Actions existed on `main` at audit. WPF has proposed API client/contracts, not a verified integrated service. Compiled Windows build and runtime have not been independently verified.

## Scope locked by 22 architecture decisions
3 Windows test hosts on LAN + local backend; 4 IT roles; monitoring CPU/RAM/Disk + app health; human approval (not auto); allowlisted **demo service restart only**; task TTL/max 3 retries/idempotency; incident resolved only after healthy probe; Replay B (events/snapshots/redacted evidence); AI failure -> manual review; advisory Learning baseline + daily disk forecast + weekly report; cloud AI model provider chosen by reproducible Research+QA benchmarks; 30d metrics and 90d audit.

## Working groups and authority
These are **role descriptions/coordination tickets**, not actual humans hired or AI agents running autonomously. A human account with repo access must accept ownership. Each lead may design and split work within its domain but cannot change a shared contract, safety policy, scope or another team's code without a reviewed proposal.

| Group/Lead | Owns | Cannot unilaterally change | Ticket |
|---|---|---|---|
| Product/UX | User journeys, acceptance criteria, flows | Safety policy and API | #9 |
| WPF | `ChatOps/` Windows desktop; WPF adapter | Backend contract | #3 |
| Platform | TypeScript API, DB, RBAC, workflow | WPF view implementation | #4 |
| Endpoint | Windows agent telemetry/health, bounded actions | Central policy schema | #5 |
| AI & Research | Reproducible cloud model benchmark, RAG, advisory learning | Production task authorization | #6 |
| QA & Security | Integration acceptance and release security gates | Business priorities | #7 |
| Delivery/Ops | Demo installer, deployment, release | QA sign-off and code policy | #8 |
| Control Tower | Priorities, dependency board, ADR changes | Domain work without review | #2 |

## Critical path
1. **WPF build verified** by Windows CI, not by presence of XAML alone. CI is intentionally *build-only*, not a proof the app works.
2. **Agree API contract** `/api/v1`: `sessions`, `overview`, `devices`, `incidents`, `requests/{id}/decision`, `replay`, `reports/weekly` — WPF client draft in `ChatOps/README.md` is the starting proposal.
3. **Backend + DB + Agent**: actual data on 3 LAN Windows hosts; not mocked telemetry.
4. **Safe response**: Policy -> human approval -> allowlisted demo action -> independent application health verification -> audit / Replay B.
5. **Advisory AI**: citations, redaction, model evaluation harness; deterministic reporting + baseline/forecast, no policy or task writes.
6. **QA pilot**: reproduce on Windows machines; validate offline/TTL/race/403/409/410/replay expired evidence; record observed result.

## Handoffs
- Product -> WPF/Platform: approved user flow and acceptance examples.
- WPF <-> Platform: **versioned JSON / OpenAPI contract**, fixtures; alterations through cross-reviewed PR.
- Platform <-> Endpoint: authenticated event/task schema, TTL and idempotency; QA review.
- Research -> QA: versioned test set, prompts, outcomes, pricing date, latency and sources. QA -> Governance approval -> Platform provider config.
- Engineering -> Delivery: signed QA verification + release build + rollback.
- Shared files (OpenAPI, DB migrations, role matrix) have one owner: **Platform**; other leads submit PR suggestions.

## Issue protocol
- Each lead decomposes its ticket into actionable tasks with: deliverable, owner, dependency, tests, link to PR.
- Use states **Not started / In progress / In review / Verified** in issue body or GitHub Projects when configured.
- A merged PR **does not** imply verified product behavior.
- No direct pushes to `main`; PR review + passing CI + QA acceptance for sensitive changes. Existing main is unprotected: administrators must enable branch protection/rulesets in GitHub Settings.
- Status updates are made when a team member actually checks in; there are no persistent autonomous AI agents created by these docs.

## Integration-first recommendation
Do not spend the next sprint designing extra high-fidelity UI. Deliver one production-like vertical slice: metrics from one test Windows Endpoint -> TypeScript Backend -> PostgreSQL -> current WPF Overview, then extend to an incident, controlled approval, health check, Replay and reports.

## Sources
- [Project scope decisions](https://docs.google.com/spreadsheets/d/1HzNBs2aavfHWfGsLv0BjbxMiJDCUq3Gig-i-2RrYOPA/edit)
- [Engineering architecture repository on Drive](https://drive.google.com/drive/folders/1DmnFWJs0ahAJsJHSLJc4PNH3zTYj3wM0)
- [PMO workstream board](https://docs.google.com/spreadsheets/d/157YPuwY-6aXOyxs3eupfeOFTt3RQ1TF5quU39IPtJgI/edit)
