"""Generate and verify deterministic synthetic fixtures against OAS 3.0."""
from datetime import datetime, timedelta, timezone
import json
from pathlib import Path
import sys

from openapi_schema_validator import OAS30Validator
from openapi_schema_validator import oas30_format_checker

from fixture_adapter import FixturePolicy, heartbeat, telemetry
from guardian_endpoint import Probe

FIXTURES = Path(__file__).resolve().parent / "fixtures"
NOW = datetime(2026, 12, 3, 7, tzinfo=timezone.utc)
POLICY = FixturePolicy(*(timedelta(seconds=n) for n in (15, 30, 45, 90, 30, 5)))
START = NOW - timedelta(minutes=2)


def validator(schema):
    contract = json.loads((FIXTURES / "agent-contract.json").read_text(encoding="utf-8"))
    root = {"components": contract["components"], "$ref": f"#/components/schemas/{schema}"}
    return OAS30Validator(root, format_checker=oas30_format_checker)


def generated_cases():
    timing = {"now": NOW, "session_start": START, "policy": POLICY}
    sample = {"sampled_at": "2026-12-03T14:00:00+07:00", "cpu_percent": 0,
              "ram_percent": 100, "disk_percent": None}
    empty = dict(sample, cpu_percent=None, ram_percent=None)
    return [
        {"schema": "Heartbeat", "payload": heartbeat("heartbeat-001", NOW, **timing)},
        {"schema": "Telemetry", "payload": telemetry(
            "sample-001", sample, probe=Probe(NOW, True), **timing)},
        {"schema": "Telemetry", "payload": telemetry("sample-002", empty, probe=None, **timing)},
        {"schema": "AgentAck", "payload": {"accepted": True, "duplicate": False,
                                           "receivedAt": "2026-12-03T07:00:00Z"}},
    ]


def main():
    expected = generated_cases()
    path = FIXTURES / "agent-cases.json"
    if sys.argv[1:] == ["--generate"]:
        path.write_text(json.dumps(expected, indent=2) + "\n", encoding="utf-8")
    elif sys.argv[1:]:
        raise SystemExit("Usage: python validate_fixtures.py [--generate]")
    fixtures = json.loads(path.read_text(encoding="utf-8"))
    if fixtures != expected:
        raise SystemExit("Fixture data differs from deterministic generation")
    for case in fixtures:
        validator(case["schema"]).validate(case["payload"])
    print(f"Validated {len(fixtures)} synthetic payloads against pinned OpenAPI 3.0 schemas")


if __name__ == "__main__":
    main()
