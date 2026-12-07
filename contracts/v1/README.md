# Contract v1 — review candidate
Version 1.0.0-draft.3. The [Phase 01 compatibility matrix and decision register](phase-01-review.md) covers Backend, WPF, Endpoint and Research. Against the foundation, select the origin-root server for GET /health. All other operations retain the /api/v1 base.
- API base /api/v1/; HTTPS for LAN; loopback HTTP development only. User bearer and agent bearer are distinct credential classes. No production secrets in fixtures. Server enforces authorization on every request; allowedActions is UX guidance only.
- JSON camelCase, arrays never null, unknown measurements null; timestamps ISO 8601 with offset, persisted UTC. Weekly query date Monday in Asia/Ho_Chi_Minh; response dates include offset. Pagination proposal fixed 25 and stable sort; empty filter means all.
- Existing WPF severity/workflow labels preserved as wire projection; canonical internal domain states to be reviewed. Error JSON {code,message,traceId}, no raw stack traces. 401 invalid session; 403 permission; 409 state/idempotency conflict; 410 expired; 404 absent or not visible. Revoke own session is additive.
- Agent proposal: HTTPS POST heartbeat and telemetry. Provisioned identity maps to a single authorized device; no device selection by payload. Stable per-agent IDs, duplicate same payload returns prior receipt; changed payload under same ID is 409. Timestamp skew, heartbeat interval/offline threshold, provisioning and WSS transport need Endpoint/QA review. No command channel or task dispatch in this revision.
- Q07 manual approval only, bounded demo service; backend must verify role/scope/state/TTL/separation of duties/allowlist atomically. No arbitrary execution. Q13 Replay B read-only, events + snapshot + redacted evidence references. Task success is not resolved; independent health probe required. Evidence retention pending review.
- Fixture JSON is synthetic, not an actual backend. It contains all five page payloads plus representative errors, offline/null and task success/probe failure. Never use fixture token as authentication.
- Review decisions: WPF (#3) confirm filters/labels and replay ambiguity; Endpoint (#5) confirm protocol/cadence; AI (#6) confirm redacted evidence and read-only report boundaries (diagnosis-specific schema separate); QA (#7) review negative cases and validate OpenAPI/fixture schemas. Product/Governance confirm role matrix and RFC #15. This is not yet an approved contract. Do not merge until affected leads review.

## Draft.2 changes

Draft.2 is based on `75628d073f8bd86e82314764d36a55f9b1762438`.
It constrains `Evidence.redactedPreview` to null when `expired` is true, including
evidence nested in replay events. For unexpired evidence the preview can be a
string or null. A missing preview is represented by explicit null. All baseline
payloads, localized WPF labels and filters, routes, security declarations, and
paging DTOs are preserved. Replay uses GET. Screenshots are subject to the server
policy gate in D07.

Protected routes use the bearer class declared on the operation. Identity and
scope come from the authenticated principal. A 401 denotes missing, invalid,
expired or wrong-class credentials. The expected server response includes a
Bearer challenge. A 403 denotes insufficient permission on a visible resource.
A 404 covers absent or hidden resources, a 409 covers a state or idempotency
conflict, and a 410 covers an expired decision request. A 400 denotes invalid
input, 429 throttling, and 503 dependency unavailability. Error payload
validation checks the JSON structure.

Timestamps use RFC 3339 with an offset, with UTC persistence. The server's
`receivedAt` is distinct from agent observation time. D02 tracks the candidate
paging rules of page 1 by default, 25 items per page, stable ordering with a
tie-breaker, and empty results as `items: []` and `hasMore: false`. Weekly
periods start Monday in Asia/Ho_Chi_Minh.

## Decisions pending affected-lead approval

All nine decisions remain pending. Draft.2 applies the D07 preview invariant
only. See the [PR #16 Platform decision register and A01–A22 mapping](https://github.com/chauhoangthuc/Mini-AIOps-System/pull/16#issuecomment-7371598705).

| Decision | Review scope | Approval owner |
| --- | --- | --- |
| D01 | Stable severity/workflow codes and localized WPF projection | WPF #3, Product #9 |
| D02 | Paging limits, date range boundaries and ambiguous PC replay | WPF #3, Product #9 |
| D03 | Cadence, freshness, clock skew, ordering, reconnect and proposed device freshness DTO fields | Endpoint #5, QA #7 |
| D04 | Bearer enrollment, revocation, rotation and signing | QA #7, Endpoint #5, Security |
| D05 | Decision TTL boundary, idempotency, authorization on retry and Q10 retry limit | Governance #2, QA #7 |
| D06 | RBAC, organization scope and separation of duties | Product #9, Governance #2, QA #7 |
| D07 | Retention duration, lifecycle proof, redaction and screenshot policy | QA #7, Governance #2, [release gate #18](https://github.com/chauhoangthuc/Mini-AIOps-System/issues/18) |
| D08 | H-03 diagnosis schema, validated citations and provenance | AI #6, QA #7 |
| D09 | Q20 Telegram alerts and weekly data provenance | Governance #2, Product #9, AI #6 |

## Reproduce validation

Run from the repository root. The package is pinned to Node major 24, with exact
dependency versions and transitive resolution in `package-lock.json`.

```sh
node --version
npm --version
npm --prefix contracts/v1 ci
npm --prefix contracts/v1 run lint
npm --prefix contracts/v1 test
git diff --check
```

Swagger Parser validates the complete OpenAPI 3.0.3 document and resolves
references. The fixture suite uses dereferenced operation schemas with Ajv's
OpenAPI nullable support and full date/time format checks. OpenAPI's
`password` format supplies only a display hint.

[`schema-cases.json`](schema-cases.json) maps each case ID to its operation ID
and component, and records the response status where applicable. Entries
without status use the request schema. Baseline IDs are keys in
[`fixtures.json`](fixtures.json), with `errors.<status>` identifying each error
payload. Positive cases carry synthetic schema-valid payloads. Negative cases
carry intentionally invalid payloads and assert the expected instance path and
validation keyword. `npm test` prints the result for each case ID.

[`behavioral-fixtures.md`](behavioral-fixtures.md) records pending runtime
expectations and their schema examples. Runtime, WPF, server, and transport
acceptance are **NOT RUN**.

## Prior draft.2 validation results

| Command | Exit | Result |
| --- | --- | --- |
| `node --version` | 0 | v24.22.3 |
| `npm --version` | 0 | 11.19.1 |
| `npm --prefix contracts/v1 ci` | 0 | Lockfile install |
| `npm --prefix contracts/v1 run lint` | 0 | OpenAPI 3.0.3 draft.2 validated |
| `npm --prefix contracts/v1 test` | 0 | 24 baseline and 9 additional payloads valid. 8 invalid payloads rejected as expected. 42 total, including suite wrapper. |
| `git diff --check` | 0 | No whitespace errors |
