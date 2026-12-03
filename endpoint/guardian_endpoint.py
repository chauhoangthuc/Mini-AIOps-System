"""Local read-only foundation; no agent transport or command execution."""
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from http.client import HTTPConnection, HTTPException
import math
import psutil


def utc_now():
    return datetime.now(timezone.utc)


def percentage(read):
    try:
        value = float(read())
        if not math.isfinite(value) or not 0 <= value <= 100:
            return None
        return value
    except (psutil.Error, OSError, ValueError, TypeError):
        return None


def collect(disk_path, *, source=psutil, clock=utc_now):
    """None means unavailable, never zero. Disk path stays local."""
    sampled_at = clock()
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
    if not math.isfinite(timeout) or timeout <= 0:
        raise ValueError("Invalid probe timeout")
    conn = connection("127.0.0.1", port, timeout=timeout)
    try:
        conn.request("GET", "/health")
        healthy = conn.getresponse().status == 200
    except (OSError, HTTPException):
        healthy = False
    finally:
        conn.close()
    return Probe(clock(), healthy)


def classify(*, connected, heartbeat_at, probe, now, max_age, session_started_at):
    """Local fixture semantics only; not an agreed Platform wire contract."""
    if max_age <= timedelta(0):
        raise ValueError("max_age must be positive")

    def fresh(t):
        return t is not None and session_started_at <= t <= now and now - t <= max_age

    if not connected:
        return ("offline", "unknown")
    if not fresh(heartbeat_at):
        return ("stale", "unknown")
    if probe is None or not fresh(probe.observed_at) or probe.healthy is None:
        return ("online", "unknown")
    return ("online", "healthy" if probe.healthy else "unhealthy")
