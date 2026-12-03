# ChatOps Guardian — Pilot readiness & operations runbook v0
Status: DRAFT / not deployed / lab access not granted. Dispatch DEL-01–03, issue #8. Checkpoint 2026-12-04 17:00 ICT. Baseline 44a8c259ce7c23c137d2aad704aaf8e74877a1e3.
References: Decisions Q01–Q22 (https://docs.google.com/spreadsheets/d/1HzNBs2aavfHWfGsLv0BjbxMiJDCUq3Gig-i-2RrYOPA/edit), PMO H-07/H-08, RFC #15, WPF #3/#11/#14, Platform #4, Endpoint #5, QA #7. All measurements and signatures below are pending.

## DEL-01 — Inventory
Sizing is a planning estimate, not a minimum vendor requirement, purchase request, benchmark or confirmed hardware. Logical IDs only.
| ID | Proposed purpose | Proposed OS | Proposed CPU/RAM/free storage | Actual owner/OS/build/IP/resources | Evidence | State |
|---|---|---|---|---|---|---|
| LAB-SRV-01 | API, DB, AI worker | supported Linux x64 or Windows Server per Platform | 4 vCPU / 16 GiB / 100 GiB SSD | TBD | none | UNVERIFIED |
| LAB-WIN-01 | WPF smoke + read-only agent | supported Windows 11 x64 | 4 vCPU / 8 GiB / 30 GiB | TBD | none | UNVERIFIED |
| LAB-WIN-02 | agent + app-health fixture | supported Windows 11 x64 | 2–4 vCPU / 8 GiB / 30 GiB | TBD | none | UNVERIFIED |
| LAB-WIN-03 | agent + offline/stale fixture | supported Windows 11 x64 | 2–4 vCPU / 8 GiB / 30 GiB | TBD | none | UNVERIFIED |

Owner inputs required: physical/VM availability and authorized machine custodian; OS edition/build, x64/ARM64, CPU/RAM/free disk; whether on same authorized isolated LAN and whether DNS, DHCP reservation and firewall changes can be approved; whether outbound HTTPS to approved model provider is allowed; location of approved backup storage; approval to collect redacted preflight output. Do not supply passwords, tokens, real personal data or public IPs in issue comments. Prefer a non-production VM for first tests.

### Runtime compatibility matrix
| Component | Candidate / requirement | Verification |
|---|---|---|
| WPF | Actual ChatOps.csproj: net10.0-windows, UseWPF=true. .NET 10 SDK on build host; matching .NET Desktop Runtime 10.x on framework-dependent Windows client (or reviewed self-contained bundle). Windows 11 supported servicing release preferred; older Windows only if current Microsoft OS/.NET support matrix allows exact edition/build. | dotnet --info; dotnet --list-sdks; dotnet --list-runtimes; Microsoft.WindowsDesktop.App 10.x; approved WPF launch log |
| Python agent/worker | candidate 3.13 or 3.14, pin after dependency compatibility and security review; separate virtual environments. Python on Windows not assumed installed. | python --version; dependency lockfile, smoke test |
| PostgreSQL | candidate 17.x or 18.x supported major; use Platform-pinned version with current patched minor; no external DB listener required in single server topology. | version from authorized DBA, migration test and restore rehearsal |
| Backend | TypeScript runtime version and package manager from Platform lockfile; exact version TBD. | manifest and health endpoint |
| Network | DNS/resolution, trusted LAN TLS, clock sync, authorized endpoint reachability; outbound allowlist only when approved. | approved lab connectivity checks; timestamps |

Official sources reviewed 2026-12-03:
- https://learn.microsoft.com/en-us/dotnet/core/install/windows
- https://learn.microsoft.com/en-us/dotnet/core/install/how-to-detect-installed-versions
- https://docs.python.org/3.13/using/windows.html
- https://docs.python.org/3.14/using/windows.html
- https://www.postgresql.org/support/versioning/

## DEL-02 — Preflight and evidence
All rows start NOT RUN; no remote access or machine changes authorized by this document. Custodian runs locally only after authorization. Store redacted evidence in approved workspace; use UTC timestamp, logical host ID, artifact version/commit, check ID, expected/actual, PASS/FAIL/BLOCKED, reviewer. Do not record usernames, secrets, raw IPs or personal files in public issues.
| Check | Expected | Initial status |
|---|---|---|
| PF-01 | Custodian explicitly approves test scope and four machine allocations | NOT RUN |
| PF-02 | OS edition/build/architecture and free CPU/RAM/disk meet reviewed plan | NOT RUN |
| PF-03 | Windows supported; .NET Desktop Runtime 10.x or self-contained artifact; SDK 10.x for build | NOT RUN |
| PF-04 | Python version/locked dependencies match Endpoint and AI | NOT RUN |
| PF-05 | DB supported patched version and isolated service identity | NOT RUN |
| PF-06 | approved LAN DNS, connectivity, trusted certificate name/chain, correct clock | NOT RUN |
| PF-07 | signed/versioned artifact, SHA-256 matches manifest; no secrets in config/logs | NOT RUN |
| PF-08 | WPF #11 Release launch/close, no unhandled exception, screenshot (redacted); mocked and live clearly distinguished | NOT RUN |
| PF-09 | Endpoint #5 read-only CPU/RAM/disk samples, timestamp, unavailable handling; no task channel enabled | NOT RUN |
| PF-10 | QA #7 reviews failure paths, isolation, redaction, release gate | NOT RUN |
| PF-11 | encrypted backup in approved storage; isolated restore and measured recovery | NOT RUN |
| PF-12 | TLS errors fail closed, inference offline => manual review; no task execution | NOT RUN |

First host gate: PF-01–03 and PF-07 for WPF; PF-01–02, PF-04, PF-07 and scope approval for local read-only telemetry. PF-06 required before connecting to server. No production or third-party network probing. Read-only local commands on authorized Windows lab: Get-ComputerInfo (select only OS name/version/build/architecture), dotnet --info, dotnet --list-runtimes, python --version; share only selected non-sensitive output. Do not run automated installation, stress tests or change firewall rules at this stage.

### Config template (illustrative names, not actual Platform/Endpoint contract)
```dotenv
APP_ENV=lab
API_BASE_URL=https://guardian.lab.example.invalid
DATABASE_HOST=localhost
DATABASE_PORT=5432
DATABASE_NAME=guardian_lab
DATABASE_CREDENTIAL_REF=UNSET
MODEL_PROVIDER=UNSET
MODEL_CREDENTIAL_REF=UNSET
ENDPOINT_ENROLLMENT_REF=UNSET
TELEMETRY_MODE=read_only
TASK_EXECUTION_ENABLED=false
```
Placeholder domain is intentionally non-resolving; replace only with approved lab DNS. Do not commit a populated .env. Do not place model key or DB password in WPF/agent. Platform owns actual setting names and default enforcement. Flags are design intentions, not evidence of implemented controls. Separate least-privilege service identities; issue per-agent enrollment credentials with expiry and rotation; revoke on decommission; use OS/approved secret store; redact before external inference. TLS cert and private key provisioned by authorized admin, no certificate-validation bypass.

## DEL-03 — Deployment topology (proposal, Q01/Q02)
```mermaid
flowchart LR
  subgraph LAN["Authorized pilot LAN"]
    W1["WIN-01: WPF + read-only agent"]
    W2["WIN-02: read-only agent"]
    W3["WIN-03: read-only agent"]
    subgraph SRV["SRV-01"]
      G["TLS ingress"]
      A["Platform API / policy"]
      D[("PostgreSQL")]
      R["AI / Learning worker"]
      G --> A
      A --> D
      A --> R
    end
    W1 -->|"HTTPS / WSS (contract TBD)"| G
    W2 -->|"HTTPS / WSS (contract TBD)"| G
    W3 -->|"HTTPS / WSS (contract TBD)"| G
  end
  R -->|"Approved HTTPS; redacted input"| M["Cloud LLM API"]
  D -->|"Encrypted backup"| B["Approved backup location"]
```
Proposed one TLS ingress on TCP 443; PostgreSQL 5432 bound locally or private service network, not exposed to endpoints; internal backend port, API routes, transport and health checks owned by Platform. No public inbound forwarding. Outbound internet for model API only if approved. DNS/cert ownership and firewall policy require custodian and QA approval. H3 worker must have no policy/task write privileges. Four roles are accounts, not four additional hosts.

### Installation runbook — gated sequence
1. Obtain lab authorization, approved inventory, network/DNS/cert plan, artifact manifest and QA authorization for test scope. Record baseline and rollback point. Stop if missing.
2. Authorized custodian prepares clean server OS and pinned runtimes per signed release bundle, separate identities, approved backup location; keep all secrets out of logs.
3. DBA initializes isolated lab DB, backs up existing lab DB if applicable, applies reviewed versioned migrations and validates expected schema. Never migrate a real production DB.
4. Install Platform and health-check via contract; verify TLS chain, authentication and DB readiness; keep task execution disabled. Enable AI worker only after privacy/credential checks and approved egress. Verify fallback to manual review.
5. Install WPF on WIN-01 from signed/hashed artifact; perform #11 launch smoke (empty/mock vs real explicit); confirm #7 sees evidence. No real integration claim before API available.
6. Install read-only agent on WIN-01 with authorized enrollment; verify samples and timestamps against local readings. Expand to WIN-02/03 only after first-host acceptance; distinguish unavailable, stale and offline from app unhealthy. No restart/task invocation at this stage.
7. QA verifies three-host readiness and approved release gates. Record actual versions, duration, evidence references and discrepancies. No pilot release without H-07 accepted.

### Health checks
Server: process readiness, database connectivity and migration version, storage free, clock sync, TLS validity, log redaction. WPF: launch, empty/offline handling, normal close. Agent: read-only telemetry, heartbeat and stale timestamps (contract TBD), app health via approved demo fixture. AI: inference unavailable -> manual review; no automatic actions. Proposed health routes are not actual API routes; obtain Platform contract. Task success never equals incident resolved; later approved demo requires independent health probe pass.

### Backup / restore / rollback
- Backup scope: lab DB logical backup with compatible PostgreSQL tools, migration version, application config (no plaintext secrets), artifact manifest and evidence pointers; encrypted at rest, access controlled; separate approved storage; verify checksum and retention.
- Before upgrade: obtain QA gate, capture current manifest + backup + schema, review reversible migrations or restore strategy. Proposed pilot RPO 24h and RTO 60min are targets only; owner/QA approval pending.
- Restore rehearsal: authorized DBA restores into a separate disposable lab database; never overwrite source DB. Validate migration version, row counts and selected sanitized incident/replay references, then run smoke against restored instance. Record measured RPO/RTO and test evidence. Destroy rehearsal copy only according to approved retention.
- Rollback trigger: failed migration/readiness, TLS/auth break, data inconsistency, QA veto. Disable new task dispatch; preserve audit; return to last approved version with compatible schema or restore isolated backup with DBA approval. Verify health + no duplicate tasks; do not replay queued actions automatically. Reopen only after QA approval.
- Retention per Q14: metrics 30 days, audit 90 days; evidence and backup retention pending security review. No plaintext secrets in backups or demo evidence.

### Demo fixture (synthetic, proposed; real lab use not yet authorized)
Use offline mock data, not personal devices, not intentional resource exhaustion or changes to live machines. Synthetic IDs LAB-WIN-01/02/03, UTC timestamps generated at test, CPU/RAM/disk values illustrative, healthy/unhealthy/unavailable labels. Scenarios: normal, missing sample, stale sample, simulated unhealthy app, AI unavailable, historical replay read-only, weekly baseline/report source reconciliation. No command execution in fixture. Later H1 approved bounded action on permitted demo service only after policy + QA approval; offline or expired tasks do not execute. No evidence of physical test or successful recovery yet.

## Handoffs and checkpoint
- #3/#11 WPF: share WIN-01 reservation status, runtime evidence, approved artifact and smoke outcome. Reuse PR #10 CI; no duplicate workflow.
- #5 Endpoint: request dependency lock, read-only package, sample evidence and enrollment contract; WIN-01 first only after authorization.
- #7 QA: preflight matrix, expected vs observed evidence, scope and signoff; request test acceptance criteria and review.
- #4 Platform: ask for exact runtime, migrations, ingress/health contract, config manifest and release bundle.
- #8 Delivery: report DEL-01 inventory 4 logical rows/0 verified; DEL-02 12 checks/0 run; DEL-03 draft only; no release/merge.
Checkpoint 2026-12-04 17:00 ICT: draft review and physical lab status, not implied pilot acceptance. H-07 and H-08 pending. No changes to scope or machine access.