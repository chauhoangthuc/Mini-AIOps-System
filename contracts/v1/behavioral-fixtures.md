# Behavioral fixtures — NOT RUN

All scenarios use synthetic identities, times and objects. Each row records an
expected behavior for review. Runtime status for every row is **NOT RUN**.
References to schema cases identify payload shapes that the local suite checks.

| ID | Gate | Scenario | Expected behavior for review | Schema example |
| --- | --- | --- | --- | --- |
| B01 | D03 / A06 | Device has a current heartbeat and an old sample. | Device stays online. The sample is stale under the configured freshness policy. | `devices`, P03 |
| B02 | D03 / A10 | On reconnect, a delayed sample arrives from the previous session. | It cannot make telemetry or probe health current or replace a newer sample. | `telemetry` |
| B03 | D03 / A06 | Same authenticated agent sends the same event type, ID and payload twice. | Return the original receipt time with duplicate marked. Connectivity and aggregation stay unchanged. | `heartbeat`, `duplicateAck` |
| B04 | D04 / A03 | User bearer sent to heartbeat, or agent bearer sent to a user-only route. | Return 401 with a Bearer challenge. | `errors.401` |
| B05 | D06 / A05 | Operator reads a device ID in another organization. | Hide the device with 404. Use 403 for denied actions on visible resources. | `errors.404`, `errors.403` |
| B06 | D05 / A09 | Server clock equals the pending request's expiresAt. | Return 410, produce an escalation/manual review event and prevent execution. | `request`, `decision`, `errors.410` |
| B07 | D05 / A08 | Authorized actor retries an accepted decision with the same key and payload. | Recheck authorization and return the stored 204 result once the retry is accepted. No second action. | `decision` |
| B08 | D05 / A08 | Same decision key is reused with a changed payload. | Return 409 and preserve the first decision. | `decision`, `errors.409` |
| B09 | D05 / A08 | A different key submits a second decision on the same request, including a concurrent attempt. | One decision is accepted. The other returns 409. | `decision`, `errors.409` |
| B10 | D06 / A04 | The proposer tries to approve the same sensitive request with an approver role. | Return 403 and make no decision or task state change. | `decision`, `errors.403` |
| B11 | D03 / A11 | Task succeeds and independent probe fails. | Incident remains unresolved. Candidate follow-up state is manual review. | `taskSuccessProbeFail`, P09 |
| B12 | D02 / A13 | Replay query uses individually well-formed timestamps with from later than to. | Return 400 without a state change. | `errors.400` |
| B13 | D02 / A13 | PC-based replay query matches multiple incidents without an explicit selection. | Candidate result is 409 with no state change, pending WPF/Product review. | `errors.409` |
| B14 | D07 / A14–A15 | Evidence expires, or its lifecycle cannot be proven. A screenshot lacks verified redaction. | Suppress evidence content and screenshot. Expired evidence retains a null preview. | P01, P02, N01, N08 |
| B15 | D03 / A06 | Authenticated agent reuses the same event ID with a changed payload. | Return 409 without refreshing connectivity or replacing the accepted sample. | `telemetry`, `errors.409` |
