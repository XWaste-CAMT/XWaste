"""Kiosk heartbeat: is the station online, camera on, model ready."""
import time

from .examples import examples_version
from .settings import get_settings

HEARTBEAT = {}  # last kiosk status, in memory


def heartbeat(body):
    HEARTBEAT.update({k: body.get(k) for k in ("camera_on", "model_ready", "model", "backend")})
    HEARTBEAT["seen"] = time.time()
    return {"settings": get_settings(), "examples_version": examples_version()}


def station_status():
    seen = HEARTBEAT.get("seen")
    age = None if seen is None else int(time.time() - seen)
    return {**{k: v for k, v in HEARTBEAT.items() if k != "seen"}, "online": age is not None and age < 45, "seconds_ago": age}
