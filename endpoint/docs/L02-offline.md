# L02 Windows handoff

Cloud producer verification uses Linux x86_64 CPython 3.12.14. The Endpoint
Lead proposes CPython 3.13.x. The earlier producer run used Linux 3.13.5.
The lock includes a resolved Windows AMD64 CPython 3.13 wheel set, including
the psutil 7.2.2 Windows ABI3 wheel. Phase 01 reproduced the offline suite on Windows
x64 build 26200 with workspace-local CPython 3.13.9 (NuGet Python), pip 25.2,
setuptools 80.9.0 and wheel 0.45.1. All 12 Windows dependency wheels from
PyPI matched the hash manifest. The full suite passed 21 tests, including
13 fixture tests. The validator accepted four payloads and pip check passed.
The isolated build produced the 0.1.0 wheel. Delivery and QA still need to
approve the production interpreter patch, runtime bundle and WIN-01 scope.

## Offline commands

Start in `endpoint/` on the reviewed SHA with a fresh venv. Supply the
reviewed wheel set locally and verify its filenames and SHA-256 digests
against `dependency-wheels.sha256`. Set `$Wheelhouse` to that directory.
On Linux use `.venv/bin/python` and the Linux wheel set.

```powershell
py -3.13 -VV
py -3.13 -m venv .venv
$Python = ".\.venv\Scripts\python.exe"
& $Python -VV
& $Python -m pip --version
& $Python -m pip install --no-index --find-links $Wheelhouse --only-binary=:all: --require-hashes -r requirements-build.lock
& $Python -m pip install --no-index --find-links $Wheelhouse --only-binary=:all: --require-hashes -r requirements-runtime.lock
& $Python -m pip install --no-index --find-links $Wheelhouse --only-binary=:all: --require-hashes -r requirements-test.lock
& $Python -m pip install --no-build-isolation --no-deps -e .
& $Python -m unittest discover -s tests -p test_fixtures.py -v
& $Python -m unittest discover -s tests -v
& $Python -m pip check
& $Python -m compileall -q guardian_endpoint.py fixture_adapter.py validate_fixtures.py tests
& $Python validate_fixtures.py
& $Python -m pip list --format=freeze
```

Record `$LASTEXITCODE` immediately after each native command and stop on
failure. Record exact SHA, UTC time, Windows release and architecture,
interpreter patch, pip/build/runtime/test versions, case counts and status.
For an approved CI run, also record the run ID and URL. Keep evidence free
of host names, personal paths, credentials and raw logs.

## Proposal for Windows CI approval

Use an approved Windows runner, an explicitly approved CPython patch and
architecture, read-only contents permissions and the commands above. Limit
triggers to Endpoint changes. QA and Governance must approve activation
before creating a workflow. WIN-01 still requires owner/custodian allocation,
Delivery's demo port and success criterion, and QA approval. The mock probe
checks fixed loopback GET /health with provisional HTTP 200 semantics. Its
socket timeout is per operation. Pilot approval needs an explicit total
probe time budget and the approved demo specification.

## Contract pin and open decisions

The schemas in `fixtures/agent-contract.json` are the four relevant
unmodified components from `contracts/v1/openapi.json` at Platform
`381570ca529cc246560fbf82cdc2bf383da99820`. The four components are identical across draft.1, draft.2 and draft.3. The excerpt records the source
file SHA-256. The OAS 3.0 validator checks these components, including
nullable metrics and date-time. The synthetic policy uses 15 s heartbeat,
30 s sample, a 45 s heartbeat window, a 90 s sample window, a 30 s probe
window and 5 s future skew. The probe window is a fixture choice. These
values and the adapter's ID syntax and length are local test inputs.

Platform and QA still need to agree on timing, skew and the server receive
clock, message size and strict keys/IDs, identity provisioning and TLS,
atomic deduplication and receipt/retry semantics, reconnect session/order,
disk volume selection and Q11 verification. Fixture acceptance covers a fake
duplicate/conflict receiver and malformed or rejected receipts. Live
transport and credential behavior remain BLOCKED.
