"""Local read-only foundation; no agent transport or command execution."""
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from http.client import HTTPConnection, HTTPException
from threading import TIMEOUT_MAX
import psutil


def utc_now():
    return datetime.now(timezone.utc)


def as_utc(value):
    if not isinstance(value, datetime) or value.utcoffset() is None:
        raise ValueError("Expected a timezone-aware timestamp")
    return value.astimezone(timezone.utc)


def valid_percentage(value):
    return type(value) in (int, float) and 0 <= value <= 100


def percentage(read):
    try:
        value = read()
        if not valid_percentage(value):
            return None
        return float(value)
    except (psutil.Error, OSError, ValueError, TypeError):
        return None


def collect(disk_path, *, source=psutil, clock=utc_now):
    """None means unavailable, never zero. Disk path stays local."""
    sampled_at = as_utc(clock())
    return {
        "sampled_at": sampled_at.isoformat(),
        "cpu_percent": percentage(lambda: source.cpu_percent(interval=0.1)),
        "ram_percent": percentage(lambda: source.virtual_memory().percent),
        "disk_percent": percentage(lambda: source.disk_usage(disk_path).percent),
    }


@dataclass(frozen=True)
class Probe:
    observed_at: datetime
    healthy: bool | None


def probe_demo(port, *, timeout=2.0, clock=utc_now, connection=HTTPConnection):
    """Fixed loopback GET /health only. No redirects, bodies, or remote targets."""
    if type(port) is not int or not 1 <= port <= 65535:
        raise ValueError("Invalid configured demo port")
    if type(timeout) not in (int, float) or not 0 < timeout <= TIMEOUT_MAX:
        raise ValueError("Invalid probe timeout")
    try:
        conn = connection("127.0.0.1", port, timeout=timeout)
        try:
            conn.request("GET", "/health")
            healthy = conn.getresponse().status == 200
        finally:
            conn.close()
    except (OSError, HTTPException):
        healthy = False
    return Probe(as_utc(clock()), healthy)


def classify(*, connected, heartbeat_at, probe, now, max_age, session_started_at):
    """Local fixture semantics only; not an agreed Platform wire contract."""
    if max_age <= timedelta(0):
        raise ValueError("max_age must be positive")

    now, session_started_at = as_utc(now), as_utc(session_started_at)
    if session_started_at > now:
        raise ValueError("Session starts in the future")

    def fresh(t):
        if t is None:
            return False
        t = as_utc(t)
        return session_started_at <= t <= now and now - t <= max_age

    if not connected:
        return ("offline", "unknown")
    if not fresh(heartbeat_at):
        return ("stale", "unknown")
    if probe is None or not fresh(probe.observed_at) or type(probe.healthy) is not bool:
        return ("online", "unknown")
    return ("online", "healthy" if probe.healthy else "unhealthy")
