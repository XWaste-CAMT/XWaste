"""SQLite schema, connections and start-up migration."""
import os
import sqlite3

from .config import DB_PATH, load_config
from .rules import purge_photos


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
CREATE TABLE IF NOT EXISTS bins (             -- real bin locations: imported from OpenStreetMap or added by staff
  id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, lat REAL NOT NULL, lng REAL NOT NULL,
  types TEXT NOT NULL,                        -- comma list of config.bins keys this bin accepts, e.g. "recycle,general"
  source TEXT NOT NULL,                       -- osm | staff
  osm_id TEXT UNIQUE,                         -- e.g. node/123456 for imported bins
  note TEXT, active INTEGER NOT NULL DEFAULT 1, created TEXT NOT NULL, updated TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS reports (          -- problems users report about a bin (or a place with no bin)
  id INTEGER PRIMARY KEY AUTOINCREMENT, ts TEXT NOT NULL, bin_id INTEGER,
  type TEXT NOT NULL,                         -- full | broken | missing | dirty | wrong_type | other
  note TEXT, photo TEXT,                      -- photo: file name in data/reports/
  lat REAL, lng REAL, accuracy_m INTEGER,
  status TEXT NOT NULL DEFAULT 'open',        -- open | in_progress | resolved
  updated TEXT NOT NULL);
"""


NEW_SCAN_COLUMNS = {"corrected_item": "TEXT", "reviewed": "INTEGER NOT NULL DEFAULT 0", "thumb": "TEXT", "embedding": "TEXT",
                    "scan_ms": "INTEGER", "visit_id": "INTEGER",
                    "lat": "REAL", "lng": "REAL"}  # lat/lng: where the mobile app took the photo (source='app')  # scan_ms: item first seen by the camera -> result shown (camera scans only)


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
