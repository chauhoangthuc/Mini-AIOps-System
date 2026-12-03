# PLT-03 — Domain and persistence review proposal
Status: draft, no approval. Baseline Q01–Q22, especially Q04, Q07–Q15, Q21; RFC #15; PR #16. This document does not grant permission or deploy schema.
## ERD and ownership
Foundation migration contains organizations -> users -> user_roles / user_sessions, organizations -> devices -> metric_samples. Device group_id reserved for future scope. Proposed next migration:
- incidents(organization_id, id, device_id, detected_at, severity, state, version), composite foreign key (organization_id, device_id) -> devices.
- action_requests(organization_id, id, incident_id, proposer_id, expires_at, status, service_id, risk_class, version); foreign keys constrained to same organization. Service identifier is a pre-reviewed demo allowlist entry, not a command string.
- decisions(organization_id, request_id UNIQUE within org, actor_id, decision, decided_at, idempotency_key, request_hash, response_status); unique(actor_id, request_id, idempotency_key) scoped by org. Backend transaction validates scope, role, state, TTL and separation of duties before writing. A changed payload for same key is conflict. Exact replay returns stored response. No auto-approval.
- task_records(organization_id, id, request_id UNIQUE within org, status, expires_at, attempt_count CHECK 0..3, outcome, completed_at); schema review only, no dispatcher in foundation. Task success is recorded separately from incident recovery. Clarify whether three refers to retries or total sends against Q10 before implementation.
- health_observations(organization_id, id, incident_id, observed_at, result, source_ref); independent probe, no task success shortcut.
- incident_events(organization_id, id, incident_id, occurred_at, event_type, snapshot_id NULL, sequence); append-only; ordered by time and sequence.
- snapshots(organization_id, id, captured_at, metric_summary JSONB); evidence_refs(organization_id, id, incident_id, sanitized_ref, expires_at NULL); event_evidence junction. Replay reads these only, never enqueues tasks. Expired refs show unavailable. Evidence retention unresolved; metrics 30d, audit 90d.
- audit_events(organization_id, id, occurred_at, actor_type, actor_id, action, target_type, target_id, outcome, trace_id, metadata_redacted JSONB); append-only writer role, restricted read; no token/password/raw logs. Retention service separated from ordinary app role. Audit event and decision committed in same transaction. Database grants/retention integration tests required.
## RBAC review matrix (proposed deny-by-default)
| Capability | System Admin | IT Lead | IT Operator | Auditor |
|---|---|---|---|---|
| Read devices in organization | yes | yes | yes | pending review; denied in foundation |
| Manage device metadata | proposed | no | no | no |
| Read incident | proposed | proposed | proposed | audit scope only |
| Propose bounded demo action | no by default | proposed | proposed | no |
| Decide pending request | no by default | proposed with policy | no | no |
| Replay B read-only | proposed | proposed | proposed | proposed audit scope |
| Weekly report | no by default | proposed | insights only | no (audit/replay) |
| Audit read | proposed scoped | no by default | no | proposed |
All unapproved grants remain denied in implementation; multi-role permissions are union only for approved grants, with policy/TTL/scope/separation restrictions taking precedence. Q05 all Operators see organization devices. Q04 requires different proposer/approver for sensitive actions; risk classification and final role matrix need Product/Governance/QA approval.
## Incident state machine (internal -> WPF projection proposal)
detected/manual_review -> Đang xem xét; awaiting_approval -> Chờ phê duyệt; approved/in_progress -> Đang xử lý; awaiting_probe -> Đang xác minh; resolved -> Đã phục hồi. Reject/expire/escalate or probe failure returns to manual review, not resolved. A request may expire without executing; manual approval required; a task result cannot directly transition to resolved. Only authorized independent healthy probe can transition to resolved. Internal states and display mapping for failure/expiry need WPF/Product review. State change + audit committed atomically; QA must exercise concurrent decisions, expired requests, duplicate keys, failed probe and read-only replay.
## Review gates
Platform owns schema; Governance #15 confirms Q07/Q13 baseline; Product #9 and QA #7 approve RBAC and state transitions; Endpoint #5 agrees timing/identity; WPF #3 agrees projection. No executable migration for the unapproved proposed domain tables and no task execution implementation in this PR.
