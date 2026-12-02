"""Sample data for pitching before real scans exist. Always flagged simulated=1."""
import random
from datetime import datetime, timedelta

from ..core.config import load_config
from ..core.db import db
from ..checks.bin_checks import create_bin_check
from ..dashboard.districts import district_for, load as load_districts
from ..reports.reports import create_report
from ..scans.scans import create_scan


def _point_in(shape, rng):
    """A random point inside one district polygon (rejection sampling in its bounding box, checked with district_for)."""
    x0, y0, x1, y1 = shape["bbox"]
    for _ in range(500):
        lat, lng = round(rng.uniform(y0, y1), 6), round(rng.uniform(x0, x1), 6)
        if district_for(lat, lng) == shape["name"]:
            return lat, lng
    return None


def _add_district_data(rng, cfg, shapes, n, items, weights, nowdt):
    """Simulated app scans, bin checks and reports at random points inside the real district polygons."""
    made = 0
    for i in range(n):
        shape = shapes[i % len(shapes)]
        pt = _point_in(shape, rng)
        if not pt:
            continue
        ts = (nowdt - timedelta(minutes=rng.randrange(30 * 24 * 60))).isoformat(timespec="seconds")
        item = rng.choices(items, weights=weights)[0]
        create_scan({"item": item, "source": "app", "label": "simulated", "lat": pt[0], "lng": pt[1],
                     "confidence": round(rng.uniform(0.62, 0.99), 3)}, simulated=True, ts=ts)
        made += 1
        if rng.random() < 0.5:    # about half the scans are followed by a bin check
            seen = cfg["items"][item]["bin"] if rng.random() < 0.65 else rng.choice(list(cfg["bins"]))
            create_bin_check({"item": item, "seen_bin": seen, "lat": pt[0], "lng": pt[1], "confidence": 0.8}, simulated=True, ts=ts)
            made += 1
        if rng.random() < 0.1:
            create_report({"type": rng.choice(["full", "broken", "missing", "dirty", "wrong_type", "other"]), "lat": pt[0], "lng": pt[1],
                           "note": "simulated"}, simulated=True, ts=ts)
            made += 1
    return made


def add_demo_data(n=320, district_n=None):
    """Insert simulated scans over the last 7 days. Flagged simulated=1 everywhere.
    With app/districts.geojson present, also add district_n (default: 12 per district) simulated app scans, bin checks and
    reports at random points inside the district polygons. Without the file only the old station scans are added."""
    cfg = load_config()
    rng = random.Random()
    items = [k for k, v in cfg["items"].items() if v["bin"]]
    weights = ([6, 3, 4, 3, 4, 4, 5, 4, 2, 1, 2, 1, 1] + [1] * len(items))[: len(items)]   # 1 for any item past the listed ones (e.g. hazardous)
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
    shapes = (load_districts() or {}).get("shapes") or []
    if shapes:
        made += _add_district_data(rng, cfg, shapes, 12 * len(shapes) if district_n is None else max(0, int(district_n)),
                                   items, weights, nowdt)
    return {"added": made}


def remove_demo_data():
    with db() as c:
        n = c.execute("DELETE FROM scans WHERE simulated=1").rowcount
        n += c.execute("DELETE FROM bin_checks WHERE simulated=1").rowcount
        n += c.execute("DELETE FROM reports WHERE simulated=1").rowcount
    return {"removed": n}
