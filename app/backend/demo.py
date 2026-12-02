"""Sample data for pitching before real scans exist. Always flagged simulated=1."""
import random
from datetime import datetime, timedelta

from .config import load_config
from .db import db
from .scans import create_scan


def add_demo_data(n=320):
    """Insert simulated scans over the last 7 days. Flagged simulated=1 everywhere."""
    cfg = load_config()
    rng = random.Random()
    items = [k for k, v in cfg["items"].items() if v["bin"]]
    weights = [6, 3, 4, 3, 4, 4, 5, 4, 2, 1, 2, 1, 1][: len(items)]
    hour_w = [0, 0, 0, 0, 0, 1, 2, 4, 6, 8, 9, 10, 10, 9, 8, 8, 9, 11, 13, 14, 12, 8, 4, 1]
    loc_w = [3, 4, 3, 5]
    nowdt = datetime.now()
    made = 0
    for _ in range(n):
        day = rng.choices(range(7), weights=[1, 1, 1, 1, 1, 1, 1.4])[0]
        hour = rng.choices(range(24), weights=hour_w)[0]
        ts = (nowdt - timedelta(days=6 - day)).replace(hour=hour, minute=rng.randrange(60), second=rng.randrange(60))
        if ts > nowdt:
            continue
        create_scan({"item": rng.choices(items, weights=weights)[0], "location": rng.choices(cfg["locations"], weights=loc_w)[0],
                     "label": "simulated", "confidence": round(rng.uniform(0.62, 0.99), 3), "source": "camera"},
                    simulated=True, ts=ts.isoformat(timespec="seconds"))
        made += 1
    return {"added": made}


def remove_demo_data():
    with db() as c:
        n = c.execute("DELETE FROM scans WHERE simulated=1").rowcount
    return {"removed": n}
