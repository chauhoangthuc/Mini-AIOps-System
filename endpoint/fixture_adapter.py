"""Synthetic observations, with no I/O or transport."""
from dataclasses import dataclass
from datetime import datetime, timedelta
import json
import re

from guardian_endpoint import as_utc, valid_percentage

FIELDS = {
    "cpu_percent": "cpuPct",
    "ram_percent": "ramPct",
    "disk_percent": "diskPct",
}
TIMESTAMP = re.compile(
    r"[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}"
    r"(?:\.[0-9]{1,6})?(?:Z|[+-][0-9]{2}:[0-9]{2})"
)
EVENT_ID = re.compile(r"[A-Za-z0-9][A-Za-z0-9_-]{0,63}")


def parse_time(value):
    if not isinstance(value, str) or not TIMESTAMP.fullmatch(value):
        raise ValueError("Expected an RFC 3339 timestamp with a known UTC offset")
    if value.endswith("-00:00"):
        raise ValueError("Expected a known UTC offset")
    # fromisoformat normalizes invalid offset minutes, so check the bounds first.
    if not value.endswith("Z") and (int(value[-5:-3]) > 23 or int(value[-2:]) > 59):
        raise ValueError("Invalid UTC offset")
    return as_utc(datetime.fromisoformat(value))


def wire_time(value):
    return as_utc(value).isoformat().replace("+00:00", "Z")


@dataclass(frozen=True)
class FixturePolicy:
    heartbeat_interval: timedelta
    sample_interval: timedelta
    heartbeat_age: timedelta
    sample_age: timedelta
    probe_age: timedelta
    future_skew: timedelta

    def __post_init__(self):
        positive = (self.heartbeat_interval, self.sample_interval, self.heartbeat_age,
                    self.sample_age, self.probe_age)
        if any(value <= timedelta(0) for value in positive) or self.future_skew < timedelta(0):
            raise ValueError("Invalid fixture timing")


def current(observed, now, session_start, max_age, future_skew):
    if observed is None:
        return False
    observed = as_utc(observed)
    return observed >= session_start and -future_skew <= now - observed <= max_age


@dataclass(frozen=True)
class FixtureStatus:
    connectivity: str
    freshness: str
    app_health: str


def fixture_status(*, heartbeat_received_at, sampled_at, probe, now, session_start, policy):
    now, session_start = as_utc(now), as_utc(session_start)
    if session_start > now:
        raise ValueError("Session starts in the future")
    online = current(heartbeat_received_at, now, session_start, policy.heartbeat_age, timedelta(0))
    fresh = current(sampled_at, now, session_start, policy.sample_age, policy.future_skew)
    probe_current = probe is not None and current(
        probe.observed_at, now, session_start, policy.probe_age, timedelta(0)
    )
    health = "unknown"
    if probe_current and type(probe.healthy) is bool:
        health = "healthy" if probe.healthy else "unhealthy"
    freshness = "unavailable" if sampled_at is None else ("fresh" if fresh else "stale")
    return FixtureStatus("online" if online else "offline", freshness, health)


def event_time(value, *, now, session_start, max_age, future_skew):
    value, now, session_start = as_utc(value), as_utc(now), as_utc(session_start)
    if session_start > now or not current(value, now, session_start, max_age, future_skew):
        raise ValueError("Observation outside fixture window")
    return wire_time(value)


def checked_id(value):
    if not isinstance(value, str) or not EVENT_ID.fullmatch(value):
        raise ValueError("Invalid synthetic event ID")
    return value


def heartbeat(event_id, observed_at, *, now, session_start, policy):
    return {"heartbeatId": checked_id(event_id),
            "observedAt": event_time(observed_at, now=now, session_start=session_start,
                                     max_age=policy.heartbeat_age, future_skew=policy.future_skew)}


def telemetry(event_id, sample, *, probe, now, session_start, policy):
    if set(sample) != {"sampled_at", *FIELDS}:
        raise ValueError("Unexpected or missing sample fields")
    metrics = {wire: sample[local] for local, wire in FIELDS.items()}
    if any(value is not None and not valid_percentage(value) for value in metrics.values()):
        raise ValueError("Invalid metric")
    sampled = parse_time(sample["sampled_at"])
    timestamp = event_time(sampled, now=now, session_start=session_start,
                           max_age=policy.sample_age, future_skew=policy.future_skew)
    # A probe later than the observation cannot describe that observation.
    health = fixture_status(heartbeat_received_at=None, sampled_at=None, probe=probe,
                            now=min(as_utc(now), sampled), session_start=session_start,
                            policy=policy).app_health
    return {"sampleId": checked_id(event_id), "sampledAt": timestamp,
            "metrics": metrics, "appHealth": health}


def immutable_body(payload):
    return json.dumps(payload, sort_keys=True, separators=(",", ":"), allow_nan=False).encode("utf-8")


def validate_ack(ack):
    if (not isinstance(ack, dict) or set(ack) != {"accepted", "duplicate", "receivedAt"}
            or type(ack["accepted"]) is not bool or type(ack["duplicate"]) is not bool):
        raise ValueError("Malformed synthetic receipt")
    parse_time(ack["receivedAt"])
    if not ack["accepted"]:
        raise ValueError("Synthetic receipt rejected")
