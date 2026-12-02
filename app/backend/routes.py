"""HTTP: static files, page aliases, the /claim/ redirect and the JSON API routes."""
import json
import os
import sys
import traceback
from http.server import SimpleHTTPRequestHandler
from urllib.parse import parse_qs, urlparse

from .config import PORT, STATIC, VENDOR, ApiError, lan_ip, load_config
from .demo import add_demo_data, remove_demo_data
from .bins import create_bin, list_bins, update_bin
from .examples import delete_example, list_examples
from .reports import create_report, get_report, list_reports, photo_path, set_status
from .scans import create_scan, list_scans, review_scan
from .settings import get_settings, save_settings
from .stats import stats
from .visits import visit_status
from .wallet import claim, get_wallet, new_wallet, redeem


PAGES = {"/": "/app.html", "/app": "/app.html", "/console": "/console.html", "/wallet": "/wallet.html"}


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=STATIC, **kw)

    def log_message(self, fmt, *args):
        # args[0] is the request line for normal logs, but an HTTPStatus for error logs (e.g. a 404 for /favicon.ico).
        # Treating it as a string crashed the handler and the browser got an empty reply.
        line = str(args[0]) if args else ""
        if "/api/" in line:
            sys.stderr.write("%s %s\n" % (self.log_date_time_string(), fmt % args))

    def translate_path(self, path):
        # /vendor/... comes straight from app/web/public/vendor (not copied into dist). Reuses the standard path checks.
        if urlparse(path).path.startswith("/vendor/"):
            saved, self.directory = self.directory, os.path.dirname(VENDOR)
            try:
                return super().translate_path(path)
            finally:
                self.directory = saved
        return super().translate_path(path)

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

    def body(self, limit=400_000):
        n = int(self.headers.get("Content-Length") or 0)
        if n > limit:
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
            cfg["lan_url"] = f"{'https' if os.environ.get('SSL_CERT') else 'http'}://{lan_ip()}:{PORT}"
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
        if p == "/api/bins" and G:
            return list_bins(qs)
        if p == "/api/bins" and P:
            return create_bin(self.body())
        if len(parts) == 4 and parts[:3] == ["", "api", "bins"] and P:
            return update_bin(int(parts[3]), self.body())
        if p == "/api/reports" and G:
            return list_reports(qs)
        if p == "/api/reports" and P:
            return create_report(self.body(limit=3_000_000))   # may carry a photo (about 2.7 MB as base64 at most)
        if len(parts) == 4 and parts[:3] == ["", "api", "reports"] and G:
            return get_report(int(parts[3]))
        if len(parts) == 5 and parts[:3] == ["", "api", "reports"] and P and parts[4] == "status":
            return set_status(int(parts[3]), self.body())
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

    def send_photo(self, rid):
        try:
            path = photo_path(rid)
            with open(path, "rb") as f:
                data = f.read()
        except (ApiError, OSError):
            return self.send_json({"error": "no photo"}, 404)
        self.send_response(200)
        self.send_header("Content-Type", "image/jpeg")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        p = urlparse(self.path).path
        parts = p.rstrip("/").split("/")
        if len(parts) == 5 and parts[:3] == ["", "api", "reports"] and parts[4] == "photo" and parts[3].isdigit():
            return self.send_photo(int(parts[3]))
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
