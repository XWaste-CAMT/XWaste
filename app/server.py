#!/usr/bin/env python3
"""Recycle Smart local server: static files + JSON API + SQLite. Standard library only.

Run:  python3 app/server.py   then open http://localhost:8000 (kiosk) and http://localhost:8000/console (staff)
Env:  PORT (default 8000), HOST (default 0.0.0.0 so phones on the same Wi-Fi can reach the wallet page)
"""
import json
import os
import random
import secrets
import socket
import sqlite3
import string
import sys
import time
import traceback
from datetime import datetime, timedelta
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

ROOT = os.path.dirname(os.path.abspath(__file__))
STATIC = os.path.join(ROOT, "static")
DB_PATH = os.path.join(ROOT, "data", "recycle_smart.db")
PORT = int(os.environ.get("PORT", "8000"))
HOST = os.environ.get("HOST", "0.0.0.0")
HEARTBEAT = {}  # last kiosk status, in memory


def load_config():
    with open(os.path.join(ROOT, "config.json"), encoding="utf-8") as f:
        return json.load(f)


SCHEMA = """
CREATE TABLE IF NOT EXISTS scans (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ts TEXT NOT NULL,                 -- local time, ISO 8601
  location TEXT NOT NULL,
  item TEXT NOT NULL,               -- key from config.items, as the AI (or visitor) decided
  label TEXT,                       -- best matching prompt
  bin TEXT NOT NULL,                -- bin shown to the visitor
  corrected_bin TEXT,               -- set by staff review
  confidence REAL,                  -- 0..1, null when the visitor picked the bin
  source TEXT NOT NULL,             -- camera | photo | manual
  points INTEGER NOT NULL,
  claim_token TEXT UNIQUE,          -- legacy per-scan QR; points are now claimed per visit (visits table)
  claimed_by TEXT,
  claimed_at TEXT,
  simulated INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS wallets (id TEXT PRIMARY KEY, points INTEGER NOT NULL DEFAULT 0, created TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS redemptions (
  id INTEGER PRIMARY KEY AUTOINCREMENT, wallet_id TEXT NOT NULL, shop_id TEXT NOT NULL,
  cost INTEGER NOT NULL, code TEXT NOT NULL, ts TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS examples (
  id INTEGER PRIMARY KEY AUTOINCREMENT, item TEXT NOT NULL, embedding TEXT NOT NULL,
  thumb TEXT, scan_id INTEGER, ts TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS visits (           -- one visitor's items at one station; claimed with one QR
  id INTEGER PRIMARY KEY AUTOINCREMENT, token TEXT UNIQUE NOT NULL, location TEXT NOT NULL,
  started TEXT NOT NULL, last TEXT NOT NULL, items INTEGER NOT NULL DEFAULT 0, points INTEGER NOT NULL DEFAULT 0,
  claimed_by TEXT, claimed_at TEXT);
"""
NEW_SCAN_COLUMNS = {"corrected_item": "TEXT", "reviewed": "INTEGER NOT NULL DEFAULT 0", "thumb": "TEXT", "embedding": "TEXT",
                    "scan_ms": "INTEGER", "visit_id": "INTEGER"}  # scan_ms: item first seen by the camera -> result shown (camera scans only)


def db():
    c = sqlite3.connect(DB_PATH, timeout=10)
    c.row_factory = sqlite3.Row
    return c


def init_db():
    os.makedirs(os.path.dirname(DB_PATH), exist_ok=True)
    with db() as c:
        c.executescript(SCHEMA)
        have = {r["name"] for r in c.execute("PRAGMA table_info(scans)")}
        for col, typ in NEW_SCAN_COLUMNS.items():
            if col not in have:
                c.execute(f"ALTER TABLE scans ADD COLUMN {col} {typ}")
        purge_photos(c, load_config())


def needs_review(cfg, confidence):
    """A scan needs staff review when the AI was unsure or the visitor picked the bin."""
    return confidence is None or confidence < float(cfg["review_below"])


def purge_photos(c, cfg):
    """Privacy: keep scan photos only while they wait for review, and never past photo_retention_days."""
    cutoff = (datetime.now() - timedelta(days=int(cfg.get("photo_retention_days", 7)))).isoformat(timespec="seconds")
    c.execute("UPDATE scans SET thumb=NULL WHERE thumb IS NOT NULL AND"
              " (reviewed=1 OR (confidence IS NOT NULL AND confidence>=?) OR ts<?)", (float(cfg["review_below"]), cutoff))


def now():
    return datetime.now().isoformat(timespec="seconds")


def lan_ip():
    """Best guess at this machine's Wi-Fi/LAN address (no packets are sent)."""
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(("10.255.255.255", 1))
        return s.getsockname()[0]
    except OSError:
        return "127.0.0.1"
    finally:
        s.close()


class ApiError(Exception):
    def __init__(self, status, msg):
        super().__init__(msg)
        self.status, self.msg = status, msg


# ---------------------------------------------------------------- settings

def get_settings():
    cfg = load_config()
    s = {"station_name": "Station 01", "location": cfg["locations"][0]}
    with db() as c:
        s.update({r["key"]: r["value"] for r in c.execute("SELECT key, value FROM settings")})
    if s["location"] not in cfg["locations"]:
        s["location"] = cfg["locations"][0]
    return s


def save_settings(body):
    cfg = load_config()
    upd = {}
    if "location" in body:
        if body["location"] not in cfg["locations"]:
            raise ApiError(400, "unknown location")
        upd["location"] = body["location"]
    if "station_name" in body:
        name = str(body["station_name"]).strip()[:40]
        if not name:
            raise ApiError(400, "station name required")
        upd["station_name"] = name
    with db() as c:
        for k, v in upd.items():
            c.execute("INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", (k, v))
    return get_settings()


# ---------------------------------------------------------------- scans

def clean_embedding(e):
    if e is None:
        return None
    if not isinstance(e, list) or not 64 <= len(e) <= 2048 or not all(isinstance(x, (int, float)) for x in e):
        raise ApiError(400, "bad embedding")
    return json.dumps([round(float(x), 5) for x in e])


def clean_thumb(t):
    if t is None:
        return None
    if not isinstance(t, str) or not t.startswith("data:image/jpeg;base64,") or len(t) > 200_000:
        raise ApiError(400, "bad thumbnail")
    return t


def item_bin(cfg, item, fallback=None):
    if item not in cfg["items"]:
        raise ApiError(400, "unknown item")
    b = cfg["items"][item]["bin"] or fallback
    if b not in cfg["bins"]:
        raise ApiError(400, "bin required for this item")
    return b


def create_scan(body, simulated=False, ts=None):
    cfg = load_config()
    item = body.get("item")
    bin_ = item_bin(cfg, item, body.get("bin"))
    location = body.get("location") or get_settings()["location"]
    if location not in cfg["locations"]:
        raise ApiError(400, "unknown location")
    source = body.get("source", "camera")
    if source not in ("camera", "photo", "manual"):
        raise ApiError(400, "bad source")
    conf = body.get("confidence")
    if conf is not None:
        conf = max(0.0, min(1.0, float(conf)))
    label = str(body.get("label") or "")[:120] or None
    thumb = clean_thumb(body.get("thumb")) if needs_review(cfg, conf) else None   # confident scans keep no photo
    ms = body.get("scan_ms")
    ms = int(ms) if isinstance(ms, (int, float)) and not isinstance(ms, bool) and 0 <= ms <= 600_000 else None
    ts = ts or now()
    pts = int(cfg["points_per_scan"])
    with db() as c:
        c.execute("BEGIN IMMEDIATE")
        visit = None
        if not simulated:  # sample data has no visits
            visit = open_visit(c, cfg, body.get("visit"), location, ts)
            if visit["items"] >= int(cfg.get("max_point_items_per_visit", 5)):
                pts = 0  # cap per visit, so re-waving items does not farm points
        cur = c.execute(
            "INSERT INTO scans(ts,location,item,label,bin,confidence,source,points,simulated,thumb,embedding,scan_ms,visit_id)"
            " VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)",
            (ts, location, item, label, bin_, conf, source, pts, 1 if simulated else 0,
             thumb, clean_embedding(body.get("embedding")), ms if source == "camera" else None, visit and visit["id"]),
        )
        sid = cur.lastrowid
        if visit:
            c.execute("UPDATE visits SET items=items+1, points=points+?, last=? WHERE id=?", (pts, ts, visit["id"]))
        purge_photos(c, cfg)
    out = {"id": sid, "bin": bin_, "points": pts}
    if visit:
        out["visit"] = {"token": visit["token"], "items": visit["items"] + 1, "points": visit["points"] + pts}
    return out


def open_visit(c, cfg, token, location, ts):
    """Continue the kiosk's current visit if it is still open, else start a new one."""
    if token:
        v = c.execute("SELECT * FROM visits WHERE token=?", (str(token),)).fetchone()
        if v and not v["claimed_by"] and v["location"] == location and \
                (datetime.fromisoformat(ts) - datetime.fromisoformat(v["last"])).total_seconds() <= int(cfg.get("visit_gap_seconds", 45)):
            return v
    tok = secrets.token_urlsafe(9)
    c.execute("INSERT INTO visits(token,location,started,last) VALUES(?,?,?,?)", (tok, location, ts, ts))
    return c.execute("SELECT * FROM visits WHERE token=?", (tok,)).fetchone()


def visit_status(token):
    with db() as c:
        v = c.execute("SELECT items,points,claimed_by FROM visits WHERE token=?", (token,)).fetchone()
    if not v:
        raise ApiError(404, "visit not found")
    return {"items": v["items"], "points": v["points"], "claimed": v["claimed_by"] is not None}


def add_example(c, item, embedding, thumb, scan_id):
    cur = c.execute("INSERT INTO examples(item,embedding,thumb,scan_id,ts) VALUES(?,?,?,?,?)", (item, embedding, thumb, scan_id, now()))
    return cur.lastrowid


def review_scan(sid, body, confirm=False):
    """Staff review: confirm the AI was right, or correct the item. Optionally teach the model."""
    cfg = load_config()
    with db() as c:
        s = c.execute("SELECT id,item,bin,thumb,embedding FROM scans WHERE id=?", (sid,)).fetchone()
        if not s:
            raise ApiError(404, "scan not found")
        if confirm:
            item, b = s["item"], s["bin"]
            c.execute("UPDATE scans SET reviewed=1, thumb=NULL WHERE id=?", (sid,))
        else:
            item = body.get("item")
            b = item_bin(cfg, item, body.get("bin"))
            c.execute("UPDATE scans SET corrected_item=?, corrected_bin=?, reviewed=1, thumb=NULL WHERE id=?", (item, b, sid))
        ex = None
        if body.get("teach"):
            if not s["embedding"]:
                raise ApiError(409, "this scan has no image data to learn from")
            if item == "unknown":
                raise ApiError(400, "pick what the item is before teaching")
            ex = add_example(c, item, s["embedding"], s["thumb"], sid)
    return {"ok": True, "item": item, "bin": b, "example_id": ex}


def list_scans(qs):
    cfg = load_config()
    flt = qs.get("filter", ["all"])[0]
    limit = min(int(qs.get("limit", ["50"])[0]), 200)
    full = qs.get("full", ["0"])[0] == "1"
    where = {
        "review": f"simulated=0 AND reviewed=0 AND (confidence IS NULL OR confidence < {float(cfg['review_below'])})",
        "corrected": "corrected_item IS NOT NULL OR corrected_bin IS NOT NULL",
        "all": "1=1",
    }.get(flt)
    if where is None:
        raise ApiError(400, "bad filter")
    cols = "id,ts,location,item,label,bin,corrected_item,corrected_bin,confidence,source,simulated,reviewed," \
           "claimed_at IS NOT NULL AS claimed, embedding IS NOT NULL AS learnable" + (",thumb" if full else "")
    with db() as c:
        rows = c.execute(f"SELECT {cols} FROM scans WHERE {where} ORDER BY id DESC LIMIT ?", (limit,)).fetchall()
    return [dict(r) for r in rows]


def needs_review_count(c, cfg):
    return c.execute(f"SELECT COUNT(*) n FROM scans WHERE simulated=0 AND reviewed=0 AND (confidence IS NULL OR confidence < ?)",
                     (float(cfg["review_below"]),)).fetchone()["n"]


# ---------------------------------------------------------------- examples

def list_examples(meta):
    with db() as c:
        if meta:
            return [dict(r) for r in c.execute("SELECT id,item,thumb,ts,scan_id FROM examples ORDER BY id DESC")]
        return [{"id": r["id"], "item": r["item"], "embedding": json.loads(r["embedding"])}
                for r in c.execute("SELECT id,item,embedding FROM examples")]


def delete_example(eid):
    with db() as c:
        if not c.execute("DELETE FROM examples WHERE id=?", (eid,)).rowcount:
            raise ApiError(404, "example not found")
    return {"ok": True}


def examples_version():
    with db() as c:
        r = c.execute("SELECT COUNT(*) n, COALESCE(MAX(id),0) m FROM examples").fetchone()
    return f"{r['n']}-{r['m']}"


# ---------------------------------------------------------------- station heartbeat

def heartbeat(body):
    HEARTBEAT.update({k: body.get(k) for k in ("camera_on", "model_ready", "model", "backend")})
    HEARTBEAT["seen"] = time.time()
    return {"settings": get_settings(), "examples_version": examples_version()}


def station_status():
    seen = HEARTBEAT.get("seen")
    age = None if seen is None else int(time.time() - seen)
    return {**{k: v for k, v in HEARTBEAT.items() if k != "seen"}, "online": age is not None and age < 45, "seconds_ago": age}


# ---------------------------------------------------------------- stats

def stats(days, include_sim):
    cfg = load_config()
    today = datetime.now().date()
    start = (today - timedelta(days=days - 1)).isoformat()
    conds = ["substr(ts,1,10)>=?"] + ([] if include_sim else ["simulated=0"])
    where = "WHERE " + " AND ".join(conds)
    eff_bin, eff_item = "COALESCE(corrected_bin, bin)", "COALESCE(corrected_item, item)"
    with db() as c:
        q = lambda sql: c.execute(sql, (start,)).fetchall()
        total = q(f"SELECT COUNT(*) n FROM scans {where}")[0]["n"]
        by_bin = {r["b"]: r["n"] for r in q(f"SELECT {eff_bin} b, COUNT(*) n FROM scans {where} GROUP BY b")}
        by_item = [dict(r) for r in q(f"SELECT {eff_item} item, COUNT(*) n FROM scans {where} GROUP BY item ORDER BY n DESC")]
        by_loc = {}
        for r in q(f"SELECT location l, {eff_bin} b, COUNT(*) n FROM scans {where} GROUP BY l, b"):
            by_loc.setdefault(r["l"], {})[r["b"]] = r["n"]
        hours = [{b: 0 for b in cfg["bins"]} for _ in range(24)]
        for r in q(f"SELECT CAST(substr(ts,12,2) AS INTEGER) h, {eff_bin} b, COUNT(*) n FROM scans {where} GROUP BY h,b"):
            hours[r["h"]][r["b"]] = r["n"]
        dayrows = {(today - timedelta(days=days - 1 - i)).isoformat(): {b: 0 for b in cfg["bins"]} for i in range(days)}
        for r in q(f"SELECT substr(ts,1,10) d, {eff_bin} b, COUNT(*) n FROM scans {where} GROUP BY d,b"):
            if r["d"] in dayrows:
                dayrows[r["d"]][r["b"]] = r["n"]
        p = q(f"SELECT COALESCE(SUM(points),0) issued, COALESCE(SUM(CASE WHEN claimed_at IS NOT NULL THEN points END),0) claimed,"
              f" COALESCE(SUM(corrected_item IS NOT NULL AND corrected_item<>item),0) wrong, AVG(confidence) avgconf FROM scans {where}")[0]
        sim_count = c.execute("SELECT COUNT(*) n FROM scans WHERE simulated=1").fetchone()["n"]
        review = needs_review_count(c, cfg)
        n_examples = c.execute("SELECT COUNT(*) n FROM examples").fetchone()["n"]
        last = c.execute("SELECT ts FROM scans WHERE simulated=0 ORDER BY id DESC LIMIT 1").fetchone()
        redeemed = c.execute("SELECT COUNT(*) n FROM redemptions").fetchone()["n"]
        # Insights for the dashboard (Track 1: what tourists throw away, where, and how well the station copes).
        top = {}
        for r in q(f"SELECT location l, {eff_item} item, COUNT(*) n FROM scans {where} GROUP BY l, item ORDER BY l, n DESC, item"):
            top.setdefault(r["l"], {"location": r["l"], "item": r["item"], "n": r["n"]})
        u = q(f"SELECT COALESCE(SUM(source='manual' OR confidence<{float(cfg['review_below'])}),0) unsure,"
              f" COALESCE(SUM(reviewed=1),0) reviewed FROM scans {where}")[0]
        vis = c.execute("SELECT COUNT(*) n, AVG(items) avg_items, COALESCE(SUM(claimed_by IS NOT NULL),0) claimed"
                        " FROM visits WHERE substr(started,1,10)>=?", (start,)).fetchone()  # visits are real scans only
        # Time to bin: real camera scans only. Sample data never has timings, so this number is always measured.
        times = sorted(r["scan_ms"] for r in c.execute(
            "SELECT scan_ms FROM scans WHERE substr(ts,1,10)>=? AND simulated=0 AND source='camera' AND scan_ms IS NOT NULL", (start,)))
    return {
        "time_to_bin": {"median_ms": median(times), "n": len(times)},
        "insights": {
            "top_by_location": [{**t, "total": sum(by_loc.get(t["location"], {}).values())} for t in top.values()],
            "unsure": u["unsure"], "reviewed": u["reviewed"],
            "visits": {"n": vis["n"], "avg_items": vis["avg_items"], "claimed": vis["claimed"]},
        },
        "days": days, "total": total, "by_bin": by_bin, "by_item": by_item, "by_location": by_loc,
        "by_hour": hours, "by_day": [{"date": d, **v} for d, v in dayrows.items()],
        "points_issued": p["issued"], "points_claimed": p["claimed"], "corrections": p["wrong"],
        "avg_confidence": p["avgconf"], "simulated_count": sim_count, "include_simulated": include_sim,
        "needs_review": review, "examples": n_examples, "last_scan": last["ts"] if last else None,
        "redemptions": redeemed, "station": station_status(), "settings": get_settings(),
    }


def median(xs):
    if not xs:
        return None
    m = len(xs) // 2
    return xs[m] if len(xs) % 2 else (xs[m - 1] + xs[m]) / 2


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


# ---------------------------------------------------------------- wallet

def new_wallet():
    wid = secrets.token_urlsafe(12)
    with db() as c:
        c.execute("INSERT INTO wallets(id,points,created) VALUES(?,?,?)", (wid, 0, now()))
    return get_wallet(wid)


def get_wallet(wid):
    with db() as c:
        w = c.execute("SELECT id,points FROM wallets WHERE id=?", (wid,)).fetchone()
        if not w:
            raise ApiError(404, "wallet not found")
        claims = c.execute("SELECT COALESCE(corrected_item,item) item, COALESCE(corrected_bin,bin) bin, points, claimed_at ts"
                           " FROM scans WHERE claimed_by=? ORDER BY claimed_at DESC LIMIT 30", (wid,)).fetchall()
        reds = c.execute("SELECT shop_id,cost,code,ts FROM redemptions WHERE wallet_id=? ORDER BY id DESC LIMIT 30", (wid,)).fetchall()
    return {"id": w["id"], "points": w["points"], "claims": [dict(r) for r in claims], "redemptions": [dict(r) for r in reds]}


def claim(body):
    """Claim a whole visit (all items scanned in it) into a wallet."""
    token, wid = str(body.get("token") or ""), body.get("wallet")
    with db() as c:
        c.execute("BEGIN IMMEDIATE")
        if not c.execute("SELECT 1 FROM wallets WHERE id=?", (wid,)).fetchone():
            raise ApiError(404, "wallet not found")
        v = c.execute("SELECT id,items,points,claimed_by FROM visits WHERE token=?", (token,)).fetchone()
        if not v:
            raise ApiError(404, "unknown code")
        if v["claimed_by"]:
            raise ApiError(409, "already claimed")
        t = now()
        c.execute("UPDATE visits SET claimed_by=?, claimed_at=? WHERE id=?", (wid, t, v["id"]))
        c.execute("UPDATE scans SET claimed_by=?, claimed_at=? WHERE visit_id=?", (wid, t, v["id"]))
        c.execute("UPDATE wallets SET points=points+? WHERE id=?", (v["points"], wid))
    return {"added": v["points"], "items": v["items"], "wallet": get_wallet(wid)}


def redeem(body):
    cfg = load_config()
    shop = next((s for s in cfg["shops"] if s["id"] == body.get("shop")), None)
    if not shop:
        raise ApiError(404, "unknown shop")
    wid = body.get("wallet")
    code = "".join(secrets.choice("ABCDEFGHJKLMNPQRSTUVWXYZ23456789") for _ in range(6))
    with db() as c:
        c.execute("BEGIN IMMEDIATE")
        w = c.execute("SELECT points FROM wallets WHERE id=?", (wid,)).fetchone()
        if not w:
            raise ApiError(404, "wallet not found")
        if w["points"] < shop["cost"]:
            raise ApiError(409, "not enough points")
        c.execute("UPDATE wallets SET points=points-? WHERE id=?", (shop["cost"], wid))
        c.execute("INSERT INTO redemptions(wallet_id,shop_id,cost,code,ts) VALUES(?,?,?,?,?)", (wid, shop["id"], shop["cost"], code, now()))
    return {"code": code, "shop": shop, "wallet": get_wallet(wid)}


# ---------------------------------------------------------------- HTTP

PAGES = {"/": "/kiosk.html", "/kiosk": "/kiosk.html", "/console": "/console.html", "/wallet": "/wallet.html"}


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=STATIC, **kw)

    def log_message(self, fmt, *args):
        # args[0] is the request line for normal logs, but an HTTPStatus for error logs (e.g. a 404 for /favicon.ico).
        # Treating it as a string crashed the handler and the browser got an empty reply.
        line = str(args[0]) if args else ""
        if "/api/" in line and "heartbeat" not in line:
            sys.stderr.write("%s %s\n" % (self.log_date_time_string(), fmt % args))

    def end_headers(self):
        p = self.path
        self.send_header("Cache-Control", "no-store" if p.startswith("/api/") else
                         "public, max-age=86400" if p.startswith("/vendor/") else "no-cache")
        super().end_headers()

    def guess_type(self, path):
        if str(path).endswith((".mjs", ".js")):
            return "text/javascript"
        if str(path).endswith(".wasm"):
            return "application/wasm"
        return super().guess_type(path)

    def send_json(self, obj, status=200):
        data = json.dumps(obj, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def body(self):
        n = int(self.headers.get("Content-Length") or 0)
        if n > 400_000:
            raise ApiError(413, "too large")
        try:
            body = json.loads(self.rfile.read(n) or b"{}")
        except json.JSONDecodeError:
            raise ApiError(400, "bad json")
        if not isinstance(body, dict):
            raise ApiError(400, "body must be a JSON object")
        return body

    def route(self, method):
        u = urlparse(self.path)
        p, qs = u.path.rstrip("/") or "/", parse_qs(u.query)
        parts = p.split("/")
        G, P, D = method == "GET", method == "POST", method == "DELETE"
        if G and p == "/api/config":
            cfg = load_config()
            cfg["lan_url"] = f"http://{lan_ip()}:{PORT}"
            cfg["settings"] = get_settings()
            return cfg
        if p == "/api/scans" and G:
            return list_scans(qs)
        if p == "/api/scans" and P:
            return create_scan(self.body())
        if len(parts) == 5 and parts[:3] == ["", "api", "scans"] and P and parts[4] in ("correct", "confirm"):
            return review_scan(int(parts[3]), self.body(), confirm=parts[4] == "confirm")
        if p == "/api/examples" and G:
            return list_examples(qs.get("meta", ["0"])[0] == "1")
        if len(parts) == 4 and parts[:3] == ["", "api", "examples"] and D:
            return delete_example(int(parts[3]))
        if p == "/api/stats" and G:
            days = int(qs.get("days", ["1"])[0])
            if days not in (1, 7, 30):
                raise ApiError(400, "days must be 1, 7 or 30")
            return stats(days, qs.get("sim", ["1"])[0] != "0")
        if p == "/api/settings" and G:
            return get_settings()
        if p == "/api/settings" and P:
            return save_settings(self.body())
        if p == "/api/heartbeat" and P:
            return heartbeat(self.body())
        if p == "/api/demo-data" and P:
            return add_demo_data()
        if p == "/api/demo-data" and D:
            return remove_demo_data()
        if p == "/api/wallets" and P:
            return new_wallet()
        if len(parts) == 4 and parts[:3] == ["", "api", "wallets"] and G:
            return get_wallet(parts[3])
        if len(parts) == 4 and parts[:3] == ["", "api", "visits"] and G:
            return visit_status(parts[3])
        if p == "/api/claim" and P:
            return claim(self.body())
        if p == "/api/redeem" and P:
            return redeem(self.body())
        raise ApiError(404, "not found")

    def handle_api(self, method):
        try:
            self.send_json(self.route(method))
        except ApiError as e:
            self.send_json({"error": e.msg}, e.status)
        except (ValueError, TypeError) as e:
            self.send_json({"error": f"bad request: {e}"}, 400)
        except Exception:  # anything unexpected: answer 500 instead of dropping the connection, and log it
            traceback.print_exc()
            self.send_json({"error": "server error"}, 500)

    def do_GET(self):
        p = urlparse(self.path).path
        if p.startswith("/api/"):
            return self.handle_api("GET")
        if p.startswith("/claim/"):  # QR target: forward to the wallet page with the token
            self.send_response(302)
            self.send_header("Location", "/wallet.html?claim=" + p.split("/", 2)[2])
            self.end_headers()
            return
        key = p.rstrip("/") or "/"
        if key in PAGES:
            self.path = PAGES[key] + ("?" + urlparse(self.path).query if urlparse(self.path).query else "")
        return super().do_GET()

    def do_POST(self):
        self.handle_api("POST")

    def do_DELETE(self):
        self.handle_api("DELETE")


def main():
    init_db()
    srv = ThreadingHTTPServer((HOST, PORT), Handler)
    ip = lan_ip()
    print(f"Recycle Smart running.\n  Kiosk screen:   http://localhost:{PORT}\n  Staff console:  http://localhost:{PORT}/console\n"
          f"  Phones on the same Wi-Fi: http://{ip}:{PORT}/wallet\n  Data: {DB_PATH}\nPress Ctrl+C to stop.")
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped.")


if __name__ == "__main__":
    main()
