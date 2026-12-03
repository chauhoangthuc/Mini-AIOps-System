# DEL-C01 offline preflight

Requires PowerShell 7. Pester 5 is needed for tests. No installer or network access is used.

Run `pwsh -NoProfile -File ./deploy/preflight/Invoke-Preflight.ps1` to validate the bundled synthetic fixture. To select another case, pass `-FixturePath` and optionally `-ManifestPath`. Run `pwsh -NoProfile -Command "Invoke-Pester -Path ./deploy/preflight/tests -CI"` for the deterministic suite.

The fixture manifest is illustrative and **not a release pin**. Exact WPF, Endpoint and Platform manifests remain owner inputs. `PASS` in `environment=fixture` means only that a synthetic value matched the synthetic manifest. It does not satisfy a lab gate. Missing/invalid inputs are `BLOCKED`; checks needing independent observation are `NOT_RUN`. PF-01, PF-08 through PF-12 cannot be automatically passed. PF-05 awaits Platform inputs; PF-06 awaits approved network scope. PF-04 compares only Python version; locked dependencies need separate review. PF-07 compares supplied hashes; it does not hash or authenticate a release artifact.

Evidence fields follow `deploy/dispatch02-acceptance.md`: schema version, PF check ID, run ID, environment, logical host ID, UTC time, artifact SHA, structured expected/actual, status, reason code, reference, reviewer status. Input keys and values are allowlisted. The output contains no raw exception, account, real path, IP, environment dump, or credential. Do not promote fixture output to `windows_lab` or `live_pilot`.

Local mode is for an authorized Windows custodian only, after LD01–03 approval and an approved evidence location. It requires `-Mode Local -AuthorizedEnvironment WIN-01 -ConfirmAuthorizedScope -ManifestPath <reviewed-manifest>` and the fixed logical ID `LAB-WIN-01`. The bundled synthetic manifest is refused. It reads selected local OS, memory, system disk, .NET and Python version values; it makes no remote call or machine change. It never reads an artifact or claims PF-07, application launch, QA approval, network state or a release gate. A local PASS is preliminary and `reviewer_status=pending`. Do not run local mode as part of Codex verification.
