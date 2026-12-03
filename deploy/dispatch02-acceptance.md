# DEL — Dispatch 02 engineering acceptance supplement
Review of PR #24 at 2a04d3d9a229e88e9f9176a63e73444b67dd829f; status: specification candidate, NOT RUN. Supersedes only evidence/gate ambiguity in pilot-readiness-v0.md, not Q01–Q22 or Platform contracts. Review by QA #7, owner/custodian, WPF #3/#11, Endpoint #5, Platform #4. No authority to access machines.

## Lab decision checklist (owner/custodian response)
| ID | Decision / input | Required before | Current |
|---|---|---|---|
| LD01 | Allocate WIN-01, physical/VM, authorized custodian and test window | local checks | pending |
| LD02 | WIN-01 Windows edition/build/arch, CPU, RAM, free disk; approved non-admin account | PF-02/03/04 | pending |
| LD03 | Local read-only check and sanitized output authorization, evidence folder ACL | PF-01 | pending |
| LD04 | WPF release package, framework-dependent/self-contained, RID, exact SDK/runtime, SHA256 | PF-07/08 | pending #3/#11/#17 |
| LD05 | Endpoint locked Python/runtime package and read-only sample acceptance, demo app health response approved | PF-04/09 | pending #5 |
| LD06 | Allocate SRV-01, supported OS, CPU/RAM/free disk and custodian | server setup | pending |
| LD07 | Approved LAN, DNS alias, trusted TLS chain, clock sync, connectivity scope, outbound provider policy | PF-06 | pending |
| LD08 | Platform exact runtime/DB version, manifest, migration version and approved health routes | PF-05/07 | pending #4 |
| LD09 | Approved encrypted backup location and retention, RPO/RTO decision | PF-11 | pending |
| LD10 | Allocate WIN-02/03 and authorize expansion | three-host pilot | pending |
Never include credentials, actual IPs, hostnames, user identifiers or raw dumps in public issue. No remote access. LD01–05 enable first-host work independently of Backend, subject to QA.

## Evidence contract (Delivery-only, not API schema)
Each record: schema_version=1, check_id PF-01..PF-12, run_id, environment (fixture|local|ci|windows_lab|live_pilot), logical_host_id, observed_at_utc ISO8601, artifact_sha or null, expected, actual (allowlisted structured values), status (PASS|FAIL|BLOCKED|NOT_RUN), reason_code or null, evidence_ref (sanitized relative path or approved link), reviewer_status (pending|accepted|rejected). PASS means measured and all expected assertions satisfied; missing dependency BLOCKED, not installed is FAIL only where required by pinned manifest, not evaluated NOT_RUN. Fixture results cannot satisfy real lab checks. No raw exception text, environment dumps, command lines containing secrets or identifiers. A script cannot attest custodian approval, reviewer signoff, or application launch merely from installed runtimes. Evidence retained under QA-approved ACL/retention; metrics 30 days/audit 90 days unchanged. Capture OS edition/build/architecture only; RAM and free space as numeric GiB; versions and checksum only. No probes beyond explicitly approved target, no device control.

## Gate separation
G0 authorized isolated work: LD01–03, local read-only scope and evidence ACL; synthetic offline fixtures do not need live host.
G1 first-host WPF: G0 + PF-02/03/07/08, exact artifact SHA, Windows interactive launch/close evidence; build success alone insufficient. For self-contained artifact validate its RID/manifest and launch; installed runtime not mandatory. SDK pin belongs WPF #17; do not modify its CI.
G2 first-host endpoint: G0 + PF-02/04/07/09; local read-only telemetry and independent approved health fixture; no network dependency for local sample.
G3 connected lab: G1/G2 + authorized SRV-01 + PF-05/06/12 and approved Platform contract; three logical hosts require separate observed evidence before H-08. No mock accepted as live data.
G4 release: H-07 accepted, all applicable checks plus QA #7 independent approval, PF-11 isolated recovery evidence and no unresolved release blockers. No release claimed at checkpoint.

## Runtime/packaging decision
WPF target net10.0-windows (ChatOps/ChatOps.csproj main 44a8c259); prefer framework-dependent x64 ZIP for controlled lab only if WPF confirms runtime availability; self-contained fallback per WPF review. SDK 10.x pin and CI owned by #17/#10, currently QA reports SDK 11.0.100 build mismatch. Python and PostgreSQL candidates in v0 are not pins; consume exact lock/version from #5/#4. Backend #22 candidate binds loopback, do not expose externally without approved ingress design. No new network protocol. TLS ingress 443 proposal, DB local/private; no bypass, no public exposure. Configuration names from approved manifests only, v0 placeholders must not be treated as executable configs.

## Local synthetic demo contract
Offline, deterministic fixture bundle separate from actual wire DTOs unless #16 approved. Use fixed UTC anchor 2026-12-03T00:00:00Z, symbolic host IDs; tag all records synthetic; cases D01 normal, D02 missing metric/null, D03 stale relative to explicit test clock (threshold supplied by fixture not production), D04 app unhealthy while endpoint reachable, D05 AI unavailable/manual review, D06 historical replay with no writes, D07 report totals reconcile to source fixture. No service restarts or action channel, no external API calls. Fixture consumer must reject accidental use as live data; no invented schema, no copying credentials. Expected outcomes in fixture manifest; no stress generation.

## Recovery rehearsal acceptance
Use disposable local PostgreSQL instance with only synthetic rows, explicit isolation verification and owner-approved environment. Consume Platform exact pinned major, compatible pg_dump/pg_restore; custom archive and checksum; restore into distinct fresh target, never source; fail if target exists or identity cannot be proven, no destructive options. Compare sorted canonical fixture rows/counts and migration marker, verify source unchanged. Negative tests: corrupted archive, source=target, missing version, existing target => stop, no partial success. Measure backup timestamp, start/end recovery UTC, actual elapsed, observed loss relative to last fixture event; proposed RPO/RTO targets not approved. No live DB restore; no claim of encryption unless measured/reviewed, local ephemeral artifact not promoted to pilot backup. QA independently reviews logs. Sources: https://learn.microsoft.com/en-us/dotnet/core/install/windows ; https://learn.microsoft.com/en-us/powershell/scripting/samples/collecting-information-about-computers ; https://www.postgresql.org/docs/18/app-pgrestore.html ; https://www.postgresql.org/docs/current/backup-dump.htm (select version-specific docs when pin supplied).

## Branch ownership
Delivery spec writer completes this change before handing PR #24 to Codex. Codex tasks are sequential on existing branch delivery/pilot-readiness-v0 only, after explicit owner transfer and verification of current head; no parallel writers, no new implementation PR. If head changed, read diff and stop on conflict; do not reset or force push. Return control to lead after each task. QA independently reviews; no merge, no live machine access.