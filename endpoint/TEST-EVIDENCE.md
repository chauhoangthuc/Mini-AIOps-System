# Dispatch 01 — local test evidence

Environment: Linux, Python 3.13.5, psutil 7.2.2. Executed locally in the
ChatGPT tool container, not GitHub Actions or Windows. 8/8 unittest methods
passed (including 8 status fixture subcases and 2 HTTP status subcases).
Read-only Linux smoke test: all three metrics available; values withheld.

Command from endpoint/: python -m unittest discover -s tests -v

```
test_invalid_port ... ok
test_non_200_including_redirect ... ok
test_status_fixtures ... ok
test_success_and_fixed_target ... ok
test_timeout ... ok
test_invalid_values ... ok
test_metrics_and_timestamp ... ok
test_partial_failure ... ok
Ran 8 tests in 0.004s
OK
LOCAL_READ_ONLY_SMOKE: PASS; OS=Linux; Python=3.13.5; psutil=7.2.2; values withheld
```

No Windows execution, actual demo probe, transport, installation, CI, or independent
QA acceptance. Fixture assumptions need Platform/Delivery review.

## END-04 Cloud verification

The [sanitized evidence](docs/offline-evidence.json) records the exact tested
source commit, commands, exit codes, dependency versions and fixture hashes.
The source archive is reproducible from the repository root with
`git archive --format=tar <sourceCommit> endpoint`. The wheel filenames
and verified hashes are recorded in [the manifest](docs/dependency-wheels.sha256).
See [L02](docs/L02-offline.md) for Windows instructions and approvals.
