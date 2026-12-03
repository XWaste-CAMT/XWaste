# WasteGuide: deployment plan

Status: draft for the team to decide. Written 2026-12-03 from the `v2` branch (commit 85ce383).

## 1. What we are deploying

One Python process (`app/server.py`, standard library only, no pip packages) that serves:

- the built pages from `app/dist` (the mobile app `/app`, the staff console `/console`, the points page `/wallet`), built by Vite;
- the JSON API under `/api/...`;
- the in-browser AI model and its files from `app/web/public/vendor` (about 110 MB, committed in git, the largest file is 45 MB, under GitHub's 100 MB limit).

Data lives in two places, both on disk:

| What | Where (default) | Notes |
|---|---|---|
| SQLite database (scans, bins, reports, wallets, staff accounts, sessions) | `app/data/recycle_smart.db`, set with `RS_DB` | Gitignored. Created on first start. |
| Report photos | `reports/` next to the database (`app/backend/reports/reports.py:12`) | Gitignored. Follows `RS_DB`, so one setting moves both. |

Both must sit on a disk that survives redeploys. The code folder must not hold them.

Phones only allow **location and camera on HTTPS** (or localhost). A public URL therefore needs a certificate. The app is not a PWA yet, so there is no install step.

## 2. Hosting options

| Option | Fit | What it takes |
|---|---|---|
| **A. Small Linux VM (AWS Lightsail or EC2) + Caddy + systemd (recommended)** | Keeps the database and photos on one disk we control. The team already uses AWS. | About half a day for the first setup, then a 1-minute deploy script. Monthly cost is a small VM (check current pricing). |
| B. Platform host (Railway or Render) with a persistent volume | Less server work. | Check the volume survives redeploys and that the plan includes it. Less control over the Python process. |
| C. Laptop + Cloudflare Tunnel (free "quick tunnel") | **Stopgap only**, e.g. for a demo tomorrow. Gives a real HTTPS URL in minutes. | The laptop must stay on and awake. The URL changes on every restart. Not for judges' long-term access. |

**Recommendation:** A for the real deployment. C if the team needs a link before A is ready.

## 3. Decisions the team needs to make first

1. **Hosting:** A, B or C (above).
2. **Domain:** buy one (Caddy gets a free Let's Encrypt certificate for it), or use a tunnel hostname for C.
3. **Public or private:** public for judges and testers (recommended), with the staff console behind sign-in. Or a private link only.
4. **Judges' staff access:** one shared demo staff account whose password is sent to the judges privately on the day, not printed in slides.
5. **What the live data contains:**
   - real bins from OpenStreetMap (`app/tools/import_osm_bins.py`) plus the bins for the demo spot, added in the console;
   - sample history for the dashboard, labelled "simulated" (`add_demo_data`, see `app/backend/demo/demo.py`). The dashboard looks empty without it. Recommended, if clearly labelled.
6. **Branch to deploy:** `v2` (CLAUDE.md says to work on `v2` and leave `main`/`v1` alone). Merging into `main` is a separate decision.

## 4. Code changes needed before going public

These are small. None of them is done yet. Each needs your go-ahead, because some change behaviour the team has agreed.

| # | Change | Why | Where |
|---|---|---|---|
| 1 | Turn **DEMO_SKIP_LOGIN off by default** (or set `DEMO_SKIP_LOGIN=0` in the server's env file) | Today the default is **on**, so anyone can open every staff route, including data and report photos, without a password. The code comment says "Never leave this on in production." | `app/backend/staff/auth.py` |
| 2 | Stop `/api/config` returning `lan_url` (the server's internal LAN IP) | Nothing in the web app reads it. On a public server it leaks the internal address. | `app/backend/settings/routes.py` (`_config`) |
| 3 | Set `COOKIE_SECURE=1` in the server env | Behind Caddy the app itself runs plain HTTP, so it does not know the cookie is on HTTPS. Without this the staff cookie is sent without the `Secure` flag. | env file (no code change) |
| 4 | Add a `deploy/` folder: `Caddyfile`, `wasteguide.service` (systemd), `deploy.sh`, `backup.sh`, `wasteguide.env.example` | Repeatable setup and deploys. | new files |
| 5 | Add a "Deploying" section to the README | So the team can redeploy without asking. | `README.md` |

Not blocking the demo, but needed before a real launch:

- **Privacy (PDPA):** the app stores report photos, coordinates, scan history and wallet IDs. CLAUDE.md requires PDPA handling. Before public use we need a short privacy notice, a contact for deletion requests, and a retention rule (for example, delete report photos after the report is resolved plus N days).
- **Rate limits:** staff sign-in (8 failures per 15 minutes) and visitor bin suggestions (10 per hour per address) are limited, both held in memory. Scan, bin check and report routes are not. Fine for a demo; add Caddy rate limiting (plugin) or app-level limits before a wide launch.
- **Map tiles:** we use the free OpenStreetMap tile server under its [usage policy](https://operations.osmfoundation.org/policies/tiles/). Fine for a demo. A real launch needs its own tile provider.

## 5. Target architecture (Option A)

```
Internet
   │  :443 (HTTPS, certificate from Let's Encrypt)   :80 (redirects to 443)
   ▼
Caddy  ── reverse proxy ──►  127.0.0.1:8000  (Python server, systemd service "wasteguide")
                                    │
                                    ├── /var/lib/wasteguide/recycle_smart.db   (RS_DB)
                                    └── /var/lib/wasteguide/reports/           (photos, next to the DB)

/opt/wasteguide/releases/<timestamp>/   one folder per deploy (code + built app/dist)
/opt/wasteguide/current  ──symlink──►  the release that is live
```

- Python binds to **127.0.0.1 only** (`HOST=127.0.0.1`), so the port is not reachable from the internet. Only 22 (SSH, from our IPs), 80 and 443 are open.
- Each deploy makes a new release folder. Rollback is pointing `current` back at the previous folder and restarting.
- Data is outside the release folders, so deploys never touch it.

### Server environment file (`/etc/wasteguide.env`, root-owned, mode 600)

```
HOST=127.0.0.1
PORT=8000
RS_DB=/var/lib/wasteguide/recycle_smart.db
DEMO_SKIP_LOGIN=0
COOKIE_SECURE=1
```

No secrets are needed: the app has no API keys. Staff passwords are stored as scrypt hashes in the database, not in this file.

## 6. Steps

### Phase 0: decisions (you, about 30 minutes)
- Answer section 3. Pick the domain (Option A or B) or the tunnel (Option C).

### Phase 1: code changes (me, after your go-ahead, about 1 hour)
- Make the five changes in section 4 on `v2`.
- Run the local smoke test and check the staff console and `/api/config`.
- Commit (with the attribution lines we use) and push `v2`.

### Phase 2: server setup, Option A (about 2 hours the first time)
1. Create an Ubuntu 24.04 LTS VM. Add your SSH key. Restrict SSH to your IP in the firewall.
2. Attach a static IP. Point the domain's A record at it. Wait for DNS.
3. Install packages: git, Python 3 (the server needs only the standard library), sqlite3, Caddy (from Caddy's official package repo), and Node 22 (Vite 7 needs Node 20.19+ or 22.12+; the laptop uses 22.14).
4. Create the system user `wasteguide`, then `/opt/wasteguide/releases` and `/var/lib/wasteguide`, owned by that user.
5. Clone the repo at `v2` into the first release folder. Run `npm ci` and `npm run build` there (`app/dist` is gitignored, so it is built on the server).
6. Install `/etc/wasteguide.env` from the example, then `wasteguide.service` into systemd. Enable and start it. Check `journalctl -u wasteguide`.
7. Install the Caddyfile (domain → `127.0.0.1:8000`). Caddy issues the certificate automatically. Reload Caddy.
8. Create staff accounts **on the server**, where the password is typed at the prompt and never stored in the repo:
   ```bash
   cd /opt/wasteguide/current/app && RS_DB=/var/lib/wasteguide/recycle_smart.db python3 tools/staff.py add <name>
   ```
9. Load bins: `RS_DB=... python3 tools/import_osm_bins.py` (needs outbound internet; the Overpass service can be busy, so retry later). Add the demo-spot bins and their types in the console.
10. Add the sample history if decision 5 says so: `add_demo_data` (labelled simulated).

### Phase 3: verify (about 30 minutes, on a real phone on mobile data, not Wi-Fi)
- `https://<domain>/app` loads with a padlock, and `http://` redirects to `https://`.
- Location prompt appears and the map centres on you. Camera opens. A photo gets a result.
- A bin check (photo of a bin) updates points. A bin report with a photo is saved and appears in the console.
- `https://<domain>/console` shows the sign-in form. `/api/dashboard` returns 401 without a cookie.
- `/api/config` contains no `lan_url`.
- From outside: port 8000 does not answer (the firewall blocks it).
- Reboot the VM. The service and Caddy come back by themselves.

### Phase 4: run it (ongoing)
- **Deploy:** `deploy.sh` runs `git pull` into a new release folder, `npm ci`, `npm run build`, moves `current`, restarts the service, and runs a health check on `/api/config`. About 1 minute.
- **Rollback:** point `current` at the previous release folder and restart.
- **Backups:** nightly `backup.sh` runs `sqlite3 recycle_smart.db ".backup '...'"` (a safe copy while the server runs) and archives `reports/`. Copy them off the VM (S3 or your laptop). Test one restore before the demo.
- **Logs:** `journalctl -u wasteguide -f` and Caddy's access log.
- **Uptime:** a free uptime monitor on `/api/config`, to email us if the site is down during judging.

## 7. Risks

| Risk | Likelihood | Mitigation |
|---|---|---|
| Staff routes open with `DEMO_SKIP_LOGIN` on | High if we forget | Change 1 in section 4, checked in Phase 3. |
| Judges' data-heavy pages slow on a small VM | Low | Size the VM at 2 GB RAM. Test the dashboard with the history loaded. |
| Database or photos lost on a VM rebuild | Medium | Backups in Phase 4, and a tested restore. |
| OpenStreetMap import blocked or slow | Medium | Run it early. If it fails, add the bins by hand in the console. |
| Certificate not issued (DNS not ready) | Medium | Set DNS first. Caddy retries. Use Option C as the stopgap. |
| Team member's laptop is the only place the data exists | Low | All live data is created on the server, not copied from the laptop. |

## 8. Open questions for the team

- Do we keep the 60 days of simulated history on the live server?
- Who holds the server login and the AWS account? (One named person, plus one backup.)
- Is the domain bought by the team, and which team member's account pays for it?
