"""Paths, settings from the environment, config.json, and small shared helpers."""
import json
import os
import socket
from datetime import datetime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))  # the app/ folder
STATIC = os.path.join(ROOT, "dist")                    # pages built by Vite from app/web (npm run build)
VENDOR = os.path.join(ROOT, "web", "public", "vendor")  # model, transformers.js, fonts: served as-is at /vendor/


DB_PATH = os.environ.get("RS_DB") or os.path.join(ROOT, "data", "recycle_smart.db")  # RS_DB: use another database file (tests)
PORT = int(os.environ.get("PORT", "8000"))
HOST = os.environ.get("HOST", "0.0.0.0")


def load_config():
    with open(os.path.join(ROOT, "config.json"), encoding="utf-8") as f:
        return json.load(f)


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
