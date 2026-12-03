# Acceptance matrix v0.1.0

Baseline `44a8c259ce7c23c137d2aad704aaf8e74877a1e3`; build evidence is PR #10 only. PASS on build/static/fixture checks is not runtime or security sign-off. Fixture labels are conceptual QA inputs, not approved API schema. No actual backend/endpoint/AI executed.

Requirements: [Q01–Q22](https://docs.google.com/spreadsheets/d/1HzNBs2aavfHWfGsLv0BjbxMiJDCUq3Gig-i-2RrYOPA/edit). Checkpoint 2026-12-04 17:00 ICT.

| Test ID | Requirement | Scenario | Expected result | Status | Actual result / evidence | Owner role / issue |
|---|---|---|---|---|---|---|
| QA-001 | Q01, Q02 | One LAN server, three Windows hosts | Server/DB on LAN; 3 registered hosts report independently | Blocked | No pilot | Delivery #8 |
| QA-002 | Q03 | Valid and invalid authentication; expired session | Valid session issued, invalid denied, expired session cannot read/write | Blocked | No backend/runtime | Platform #4/WPF #11 |
| QA-003 | Q03, Q05 | System Admin role | Only approved admin matrix permissions granted; other org inaccessible | Blocked | Role matrix pending | Platform #4 |
| QA-004 | Q03, Q04 | IT Lead role | Authorized decisions only; sensitive self-approval denied | Blocked | Role/risk matrix pending | Platform #4 |
| QA-005 | Q03, Q05 | IT Operator role | Reads all devices in own org; only approved actions granted | Blocked | Role matrix pending | Platform #4 |
| QA-006 | Q03, Q21 | Auditor role | Audit/replay reads scoped; mutation denied | Blocked | Role matrix pending | Platform #4 |
| QA-007 | Q03, Q04, Q05 | Multi-role session and scope | Approved combined permissions; separation of duties applies to actor identity; cross-org denied | Blocked | Role/risk matrix pending | Platform #4 |
| QA-008 | Q06 | CPU/RAM/Disk and app health | All 4 signals preserved and detection matches approved thresholds | Blocked | No telemetry interface | Endpoint #5 |
| QA-009 | Q07, Q08 | Allowed demo action and manual approval | Only allowlisted demo restart after authorized decision; read/status/log allowed; other actions denied | Blocked | No policy/endpoint interface | Platform #4/Endpoint #5 |
| QA-010 | Q04, Q08 | Sensitive self-approval; simultaneous approval/reject | Sensitive proposer cannot approve own request; exactly one terminal decision persisted | Blocked | Risk and atomic decision contract pending | Platform #4 |
| QA-011 | Q09, Q10 | Expired approval/TTL boundary | At/after expiry no execution, escalate; no late reconnect execution | Blocked | TTL semantics pending | Platform #4/Endpoint #5 |
| QA-012 | Q10 | Duplicate request and task delivery | Same key/task ID causes no duplicate decision or service action | Blocked | Idempotency contract pending | Platform #4/Endpoint #5 |
| QA-013 | Q06, Q10 | Offline, stale metrics, reconnect | Stale shown; bounded retries within TTL (max 3 per Q10; exact counting pending); reconnect does not replay expired task | Blocked | No endpoint runtime | Endpoint #5 |
| QA-014 | Q11 | Task succeeds but probe fails | Incident not resolved; independent probe pass required | Blocked | No workflow/probe implementation | Platform #4/Endpoint #5 |
| QA-015 | Q12 | AI unavailable or missing runbook | Manual review and monitoring continue; no fabricated result or action | Blocked | No AI interface | Research #6 |
| QA-016 | Q13 | Replay B events/snapshot/evidence refs; scrub | Historical reads only, no dispatch or mutation, chronological events | Blocked | No replay backend | Platform #4 |
| QA-017 | Q13, Q14 | Missing or expired evidence/snapshot | Visible missing/expired marker; references intact, no payload disclosed | Blocked | Evidence retention pending | Platform #4 |
| QA-018 | Q14 | Metrics/audit retention | Metrics 30d, audit 90d; payload policy separate | Blocked | No DB/retention job | Platform #4 |
| QA-019 | Q15, Q19 | Synthetic sensitive fields in logs/evidence | Only sanitized payload reaches external AI; no secret in logs | Blocked | No redaction pipeline | Research #6/Platform #4 |
| QA-020 | Q16, Q17 | Baseline and daily forecast / weekly reports | Approved three outputs only; daily prediction and weekly candidate training; no realtime training | Blocked | No Learning Worker | Research #6 |
| QA-021 | Q18 | Candidate model approval | Unreviewed candidate cannot replace active model; versioned reviewer approval | Blocked | No model registry | Research #6 |
| QA-022 | Q16, Q18, Q19 | Learning isolation | Separate least-privilege identity; no policy/task writes/dispatch; no execution token | Blocked | No grants/service implementation | Platform #4/Research #6 |
| QA-023 | Q19 | Cloud provider harness | Same versioned sanitized inputs, no client secrets; model choice after QA/Governance approval | Blocked | Harness/dataset pending | Research #6 |
| QA-024 | Q20 | Telegram alert only | Alerts delivered; no approval or dispatch via Telegram; WPF manual approval | Blocked | No notification implementation | Platform #4 |
| QA-025 | Q21 | Weekly report and operator insights | Lead report, operator read-only insights, auditor audit/replay; totals exactly match SQL/source; no-data shown explicitly | Blocked | No reporting contract/DB | Platform #4/Research #6 |
| QA-026 | Q22 | H1/H2/H3 end-to-end | All 3 MVP directions verified on agreed pilot; no unauthorized execution | Blocked | Integration unavailable | All leads |
| QA-027 | Q01, Q22 | Windows WPF Release compile | Restore/build succeeds with 0 compiler errors/warnings | PASS | Run 47051745499, job 144065133256: 0/0; selected SDK 11.0.100 (issue #17) https://github.com/chauhoangthuc/Mini-AIOps-System/actions/runs/47051745499 | WPF #11 |
| QA-028 | Q03, Q22 | Windows WPF runtime smoke | Launch/no API guidance/login dialog/exit without crash | Not run | Windows runtime evidence requested #11 | WPF #11 |
| QA-029 | Q03, Q04, Q09 | WPF client 401/403/409/410 responses | Session expiry / error messages / refresh observed using approved mock or backend | Not run | Windows runtime unavailable; draft interface | WPF #11 |
| QA-030 | Q03, Q19 | Static client transport guard | Source restricts HTTP to loopback and allows HTTPS | PASS | Static source scan only; no TLS/runtime proof | QA |
| QA-031 | Q03, Q19 | Static client redirects/cookies guard | Source disables automatic redirects and cookies | PASS | Static source scan only | QA |
| QA-032 | Q03 | Static session token guard | Source rejects empty access token and sets bearer header | PASS | Static source scan only | QA |
| QA-033 | Q03 | Static 401 handler | Source checks unauthorized and invokes session-expired event for active session | PASS | Static source scan only; UI not tested | QA |
| QA-034 | Q09, Q10 | Static idempotency hook | Client source accepts and adds Idempotency-Key when supplied | PASS | Static source scan only; no dedup proof | QA |
| QA-035 | Q11 | Static independent task and probe fields | IncidentDetail contains separate TaskStatus and ProbeResult fields | PASS | Static DTO scan only; transition not tested | QA |
| QA-036 | Q13, Q14 | Static expired preview guard | Evidence DTO has expired preview marker before redacted preview | PASS | Static DTO scan only; no backend privacy proof | QA |
| QA-037 | Q03, Q09, Q10, Q11, Q12, Q13, Q15, Q21 | Fixture manifest integrity | Every scenario fixture maps to existing matrix ID, contains synthetic input and expected result | PASS | Fixture validation only; no product executed | QA |
