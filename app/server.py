#!/usr/bin/env python3
"""Recycle Smart local server: static files + JSON API + SQLite. Standard library only.

Run:  python3 app/server.py   then open http://localhost:8000 (kiosk) and http://localhost:8000/console (staff)
Env:  PORT (default 8000), HOST (default 0.0.0.0 so phones on the same Wi-Fi can reach the wallet page)

The code lives in backend/, one module per job:
  config.py   paths, env, config.json, helpers     db.py        schema, connections, migration
  rules.py    review, photo privacy, input checks   settings.py  station name and location
  scans.py    create, list, review scans            visits.py    one QR per visit
  examples.py taught examples                       wallet.py    claim points, redeem rewards
  stats.py    dashboard numbers and insights        demo.py      sample data
  station.py  kiosk heartbeat                        routes.py    HTTP handler and API routes
"""
from http.server import ThreadingHTTPServer

import os
import sys

from backend.config import DB_PATH, HOST, PORT, STATIC, lan_ip
from backend.db import init_db
from backend.routes import Handler


def main():
    if not os.path.exists(os.path.join(STATIC, "kiosk.html")):
        sys.exit("The web pages are not built yet. Run:  npm install  (once, needs internet)  then  npm start")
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
