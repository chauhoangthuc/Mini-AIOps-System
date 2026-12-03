from datetime import timedelta
from http.client import BadStatusLine
import unittest
from unittest.mock import Mock

from fixture_adapter import fixture_status, heartbeat, immutable_body, parse_time, telemetry, validate_ack
from guardian_endpoint import Probe, probe_demo
from validate_fixtures import NOW, POLICY, START, generated_cases, validator

TICK = timedelta(microseconds=1)
TIMING = dict(now=NOW, session_start=START, policy=POLICY)
SAMPLE = dict(sampled_at="2026-12-03T07:00:00Z", cpu_percent=0, ram_percent=100, disk_percent=None)


class PayloadTests(unittest.TestCase):
    def test_generated_payloads(self):
        cases = generated_cases()
        for case in cases:
            with self.subTest(schema=case["schema"]):
                validator(case["schema"]).validate(case["payload"])
        self.assertEqual(cases[1]["payload"]["metrics"], dict(cpuPct=0, ramPct=100, diskPct=None))
        self.assertEqual(cases[2]["payload"]["metrics"], dict(cpuPct=None, ramPct=None, diskPct=None))

    def test_invalid_metrics(self):
        for value in (True, "0", float("nan"), float("inf"), -1, 101, 10**1000):
            with self.subTest(value=type(value).__name__):
                with self.assertRaises(ValueError):
                    telemetry("sample-001", dict(SAMPLE, cpu_percent=value), probe=None, **TIMING)

    def test_missing_and_extra_fields(self):
        missing = dict(SAMPLE)
        del missing["cpu_percent"]
        for sample in (missing, dict(SAMPLE, deviceId="synthetic")):
            with self.assertRaises(ValueError):
                telemetry("sample-001", sample, probe=None, **TIMING)
        valid = generated_cases()[1]["payload"]
        for metrics in ({}, dict(valid["metrics"], cpuPct=False), dict(valid["metrics"], cpuPct=101)):
            self.assertFalse(validator("Telemetry").is_valid(dict(valid, metrics=metrics)))

    def test_timestamp_and_window(self):
        self.assertEqual(parse_time("2026-12-03T14:00:00+07:00"), NOW)
        for raw in ("2026-12-03T07:00:00", "bad", "2026-02-30T07:00:00Z",
                    "2026-12-03T07:00:00+00:75", "2026-12-03T07:00:00-00:00"):
            with self.subTest(raw=raw), self.assertRaises(ValueError):
                parse_time(raw)
        for offset in (POLICY.future_skew, -POLICY.sample_age):
            sample = dict(SAMPLE, sampled_at=(NOW + offset).isoformat())
            telemetry("sample-001", sample, probe=None, **TIMING)
        for offset in (POLICY.future_skew + TICK, -POLICY.sample_age - TICK):
            sample = dict(SAMPLE, sampled_at=(NOW + offset).isoformat())
            with self.assertRaises(ValueError):
                telemetry("sample-001", sample, probe=None, **TIMING)
        with self.assertRaises(ValueError):
            heartbeat("heartbeat-001", NOW.replace(tzinfo=None), **TIMING)

    def test_synthetic_retry_duplicate_and_conflict(self):
        # Isolated fake receiver, with one implicit synthetic agent.
        seen = {}

        def send(event_type, event_id, body):
            key = (event_type, event_id)
            if key not in seen:
                seen[key] = body
                return "accepted"
            return "duplicate" if seen[key] == body else "conflict"

        payload = telemetry("sample-001", SAMPLE, probe=None, **TIMING)
        body = immutable_body(payload)
        self.assertEqual(send("sample", payload["sampleId"], body), "accepted")
        payload["metrics"]["cpuPct"] = 1
        self.assertEqual(send("sample", "sample-001", body), "duplicate")
        self.assertEqual(send("sample", "sample-001", immutable_body(payload)), "conflict")
        distinct = heartbeat("heartbeat-001", NOW, **TIMING)
        self.assertNotEqual(distinct["heartbeatId"], payload["sampleId"])
        self.assertEqual(send("heartbeat", distinct["heartbeatId"], immutable_body(distinct)), "accepted")
        for invalid in ("", " ", "x" * 65, False):
            with self.assertRaises(ValueError):
                heartbeat(invalid, NOW, **TIMING)

    def test_ack_fails_closed(self):
        ack = generated_cases()[3]["payload"]
        validate_ack(ack)
        validate_ack(dict(ack, duplicate=True))
        for invalid in ({}, dict(ack, accepted=1), dict(ack, accepted=False),
                        dict(ack, receivedAt="bad"), dict(ack, duplicate=None)):
            with self.assertRaises(ValueError):
                validate_ack(invalid)


class ClassificationTests(unittest.TestCase):
    def status(self, heartbeat_at=NOW, sample_at=NOW, probe=None, start=START):
        status = fixture_status(heartbeat_received_at=heartbeat_at, sampled_at=sample_at,
                                probe=probe, now=NOW, session_start=start, policy=POLICY)
        return status.connectivity, status.freshness, status.app_health

    def test_independent_axes(self):
        self.assertEqual(self.status(None, NOW, Probe(NOW, True)), ("offline", "fresh", "healthy"))
        self.assertEqual(self.status(NOW, START, Probe(NOW, False)), ("online", "stale", "unhealthy"))
        self.assertEqual(self.status(NOW, None), ("online", "unavailable", "unknown"))

    def test_exact_age_boundaries(self):
        for offset, expected in ((TICK, ("online", "fresh", "healthy")),
                                 (timedelta(0), ("online", "fresh", "healthy")),
                                 (-TICK, ("offline", "stale", "unknown"))):
            with self.subTest(offset=offset):
                self.assertEqual(self.status(
                    NOW - POLICY.heartbeat_age + offset, NOW - POLICY.sample_age + offset,
                    Probe(NOW - POLICY.probe_age + offset, True)), expected)

    def test_reconnect_session_boundary_and_future_probe(self):
        start = NOW - timedelta(seconds=5)
        for offset, health in ((-TICK, "unknown"), (timedelta(0), "healthy"), (TICK, "healthy")):
            with self.subTest(offset=offset):
                self.assertEqual(self.status(probe=Probe(start + offset, True), start=start)[2], health)
        self.assertEqual(self.status(probe=Probe(NOW + TICK, True))[2], "unknown")
        self.assertEqual(self.status(probe=Probe(NOW, None))[2], "unknown")
        self.assertEqual(telemetry("sample-001", SAMPLE, probe=Probe(NOW + TICK, True),
                                   **TIMING)["appHealth"], "unknown")

    def test_invalid_clock(self):
        with self.assertRaises(ValueError):
            self.status(sample_at=NOW.replace(tzinfo=None))
        with self.assertRaises(ValueError):
            self.status(start=NOW + TICK)


class ProbeFailureTests(unittest.TestCase):
    def test_only_headers_read(self):
        factory = Mock()
        response = factory.return_value.getresponse.return_value
        response.status = 302
        self.assertFalse(probe_demo(8080, connection=factory, clock=lambda: NOW).healthy)
        factory.assert_called_once()
        factory.return_value.request.assert_called_once_with("GET", "/health")
        response.read.assert_not_called()

    def test_invalid_timeout(self):
        factory = Mock()
        for value in (True, None, "2", float("inf"), float("nan"), -1, 0):
            with self.subTest(timeout=value), self.assertRaises(ValueError):
                probe_demo(8080, timeout=value, connection=factory)
        factory.assert_not_called()

    def test_constructor_header_and_close_failures(self):
        for failure in ("constructor", "header", "close"):
            with self.subTest(failure=failure):
                factory = Mock()
                conn = factory.return_value
                conn.getresponse.return_value.status = 200
                if failure == "constructor":
                    factory.side_effect = OSError()
                elif failure == "header":
                    conn.getresponse.side_effect = BadStatusLine("synthetic")
                else:
                    conn.close.side_effect = OSError()
                self.assertFalse(probe_demo(8080, connection=factory, clock=lambda: NOW).healthy)
                if failure != "constructor":
                    conn.close.assert_called_once()
