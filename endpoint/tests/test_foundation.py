import unittest
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from unittest.mock import Mock
import psutil
from guardian_endpoint import collect, probe_demo, classify, Probe

NOW = datetime(2026, 12, 3, 7, tzinfo=timezone.utc)


class TelemetryTests(unittest.TestCase):
    def setUp(self):
        self.source = Mock()
        self.source.cpu_percent.return_value = 0
        self.source.virtual_memory.return_value = SimpleNamespace(percent=37.5)
        self.source.disk_usage.return_value = SimpleNamespace(percent=80)

    def sample(self):
        return collect("fake-root", source=self.source, clock=lambda: NOW)

    def test_metrics_and_timestamp(self):
        self.assertEqual(self.sample(), dict(sampled_at=NOW.isoformat(), cpu_percent=0.0, ram_percent=37.5, disk_percent=80.0))
        self.source.disk_usage.assert_called_once_with("fake-root")

    def test_partial_failure(self):
        self.source.disk_usage.side_effect = OSError("sensitive path")
        self.source.cpu_percent.side_effect = psutil.AccessDenied()
        self.assertEqual(self.sample(), dict(sampled_at=NOW.isoformat(), cpu_percent=None, ram_percent=37.5, disk_percent=None))

    def test_invalid_values(self):
        self.source.cpu_percent.return_value = float("nan")
        self.source.virtual_memory.return_value.percent = -1
        self.source.disk_usage.return_value.percent = 101
        self.assertEqual(self.sample(), dict(sampled_at=NOW.isoformat(), cpu_percent=None, ram_percent=None, disk_percent=None))


class HealthTests(unittest.TestCase):
    def test_success_and_fixed_target(self):
        factory = Mock()
        conn = factory.return_value
        conn.getresponse.return_value.status = 200
        self.assertEqual(probe_demo(8080, connection=factory, clock=lambda: NOW), Probe(NOW, True))
        factory.assert_called_once_with("127.0.0.1", 8080, timeout=2.0)
        conn.request.assert_called_once_with("GET", "/health")
        conn.close.assert_called_once()

    def test_non_200_including_redirect(self):
        for status in (302, 503):
            with self.subTest(status=status):
                factory = Mock()
                factory.return_value.getresponse.return_value.status = status
                self.assertEqual(probe_demo(8080, connection=factory, clock=lambda: NOW), Probe(NOW, False))

    def test_timeout(self):
        factory = Mock()
        factory.return_value.request.side_effect = TimeoutError()
        self.assertEqual(probe_demo(8080, connection=factory, clock=lambda: NOW), Probe(NOW, False))
        factory.return_value.close.assert_called_once()

    def test_invalid_port(self):
        factory = Mock()
        with self.assertRaises(ValueError):
            probe_demo(0, connection=factory)
        factory.assert_not_called()

    def test_status_fixtures(self):
        old = NOW - timedelta(seconds=90)
        start = NOW - timedelta(seconds=10)
        cases = [
            (False, NOW, Probe(NOW, True), ("offline", "unknown")),
            (True, old, Probe(NOW, True), ("stale", "unknown")),
            (True, NOW, Probe(old, True), ("online", "unknown")),
            (True, NOW, Probe(NOW, False), ("online", "unhealthy")),
            (True, NOW, Probe(NOW, True), ("online", "healthy")),
            (True, NOW, None, ("online", "unknown")),
            (True, NOW + timedelta(seconds=1), Probe(NOW, True), ("stale", "unknown")),
            (True, NOW, Probe(NOW - timedelta(seconds=20), True), ("online", "unknown")),
        ]
        for connected, heartbeat, probe, expected in cases:
            with self.subTest(expected=expected, heartbeat=heartbeat, probe=probe):
                self.assertEqual(classify(connected=connected, heartbeat_at=heartbeat, probe=probe, now=NOW, max_age=timedelta(seconds=30), session_started_at=start), expected)
