# Endpoint foundation — Dispatch 01

Read-only local Python project. No enrollment, agent network transport, task runner,
service control, log collection or remote machine access. Internal dictionaries and
fixture states are **not** the Platform wire contract.

## Local tests

Follow the [offline test instructions](docs/L02-offline.md) to install the build,
runtime and test locks in an isolated environment, then run the fixture validator
and the full unit suite from `endpoint/`.

END-01: `collect(disk_path)` reads CPU, RAM and the explicitly selected disk's
usage percentages with an ISO-8601 UTC sample-start timestamp. `None` means
unavailable; zero is valid. Errors are not exported as text. CPU sampling uses a
0.1 s local measurement window; the scheduling interval is not yet decided.

END-02: fixtures in `test_status_fixtures` cover disconnected, stale, future
heartbeat, reconnect with old health observation, and fresh observations. Local
fixture freshness requires timestamps in the current session. Platform owns
identity, enrollment/auth, transport, telemetry schema, freshness thresholds,
reconnect semantics and error mapping; all await review.

END-03: `probe_demo(port)` performs only GET /health against 127.0.0.1 on the
explicitly approved demo port, with a socket timeout and no redirect handling or
body collection. HTTP 200 is the provisional fixture success criterion, pending
Delivery/Platform confirmation; non-200/transport failures indicate unhealthy
when connectivity is fresh. Offline or stale observations yield unknown app health.
A healthy probe does not itself close an incident; Backend owns resolution.

## Evidence and gates

Unit tests use mocks and synthetic timestamps, including the HTTP connection.
See the L02 handoff for Windows fixture evidence. Live telemetry, the real
demo application and independent QA acceptance remain pending. Delivery #8 must provide first authorized Windows host,
Python/runtime permission and the demo health specification. Platform #4 must
provide the reviewed agent contract. QA #7 reviews the fixtures and lab evidence.
Run one host before expanding to three. No control actions in this foundation.

## END-04 offline acceptance

See [the L02 handoff](docs/L02-offline.md) for clean environment commands,
Python compatibility evidence and the remaining approvals. Run
`python validate_fixtures.py` from this directory with the test lock installed.
The fixture adapter uses a caller-owned ID for each logical event. Keep the
serialized bytes returned by `immutable_body` for a simulated retry.

The original `collect`, `probe_demo` and `classify` entry points remain
available. Timestamps require an aware clock. The fixture adapter also exposes
independent connectivity, sample freshness and probe health. Its elapsed
windows compare injected UTC observation times and an explicit synthetic
session start. There is no scheduler. If a pilot later schedules collection,
use a monotonic clock for elapsed scheduling and retain UTC for event times.
