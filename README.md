# Recycle Smart (CMU Zero-Waste Hackathon 2026)

AI camera station for tourist-spot waste bins. A visitor holds an item up to the camera, the screen shows which bin it goes in (colour + icon, TH / EN / 中文 / 한국어), the scan is logged, and a QR code gives them points to spend at partner shops.

---

## How to run it (step by step)

### 1. One-time setup

You need **Python 3**, **Node.js 20 or newer** and **Safari** (Chrome also works). No account needed.

Open the **Terminal** app and check both:

```bash
python3 --version
node --version
```

You need `Python 3.9` or higher and `v20` or higher. If not, install Python from https://www.python.org/downloads/ and Node.js from https://nodejs.org.

Then, once, in the project folder (this needs internet; after that everything runs offline):

```bash
cd XWaste
npm install
```

### 2. Start it

In Terminal, in the project folder:

```bash
npm start
```

This builds the web pages (a second or two) and starts the server. Leave this Terminal window open. It prints the address, `http://localhost:8000`. The app runs only while this window is running.

If the pages are already built and nothing changed, `python3 app/server.py` starts the server alone.

> macOS may ask "Do you want Python to accept incoming network connections?" Click **Allow**. Phones need it.

### 3. Open the three screens

Use **Safari**. Open each address in its own tab.

| Screen | Address | For |
|---|---|---|
| **Kiosk** | http://localhost:8000 | The visitor screen with the camera. Use View > Enter Full Screen in Safari. |
| **Console** | http://localhost:8000/console | Staff: dashboard, review & teach, settings. |
| **Wallet** | http://localhost:8000/wallet | The visitor's phone page. |

### 4. Turn the camera on

When the kiosk opens, Safari asks **"localhost wants to use your camera"**. Click **Allow**. The first load takes a few seconds while the AI model starts.

If the screen says **"Camera is off"**:
1. Click the **aA** button at the left of Safari's address bar, or Safari menu > Settings > Websites > Camera, set **localhost** to **Allow**, then **tap the screen**.
2. Or tap the screen, then click Allow when Safari asks.
3. If it says the camera is in use, quit Zoom, FaceTime or any other app using it, then tap the screen.
4. Still nothing? Check macOS **System Settings > Privacy & Security > Camera** and make sure Safari is switched on, then reload. Quit and reopen Safari if it still fails.
5. No camera at all (or just testing)? Click the small **gear** icon (bottom right) and choose **Use a photo**.

### 5. Try the demo

1. Hold an item (a bottle, a can, a banana, a towel) in the frame and keep it still for a moment.
2. The screen turns the colour of the bin: yellow RECYCLE, green ORGANIC, blue GENERAL. Hold up the next item straight away; it replaces the result.
3. When you're done, scan the one QR code next to the instructions with your phone (same Wi-Fi as the laptop). The wallet opens and you get **+10 points per item** (up to 5 items per visit). A visit ends 45 s after the last item.
4. If the AI isn't sure, it asks which bin and highlights the two likeliest ones.
5. Open the console to see the scan on the dashboard.

On the console, **Add sample data** fills the dashboard for a presentation. Sample rows are always labelled "sample" and can be removed.

### 6. Stop it

Click the Terminal window and press `Ctrl+C`. To start again, repeat step 2. Your data is kept.

To use another port: `PORT=8080 npm start`.

### For developers: live reload

Run two Terminal windows in the project folder:

```bash
python3 app/server.py   # the API (build once with npm run build first)
npm run dev             # the pages with live reload, at http://localhost:5173
```

Edit files in `app/web/` and the browser reloads. Note: the QR code on the kiosk points to the Python server (port 8000), which serves the last build.

---

## When something goes wrong

| Problem | Fix |
|---|---|
| "Cannot reach the station server" | The server isn't running. Do step 2 again. |
| "The web pages are not built yet" | Run `npm install` once, then `npm start`. |
| `Address already in use` | An old server is still running. Press `Ctrl+C` in its window, or use `PORT=8080 npm start`. |
| Camera is off | See step 4. |
| Phone can't open the QR link | Phone must be on the same Wi-Fi. In macOS **System Settings > Network > Firewall**, allow Python, or turn the firewall off for the demo. |
| It guesses the wrong bin | In the console, open **Review & teach**, pick what the item really is, press **Save and teach**. It remembers. |
| Start from zero | Stop the server, delete `app/data/recycle_smart.db`, start again. |

---

## The AI

- **Model:** MobileCLIP-S0, run inside the browser (works offline; files are in `app/web/public/vendor/`, about 108 MB).
- **How it decides:** it compares the camera image with short descriptions of each item in `app/config.json` (`"prompts"`), e.g. `"a towel with a printed picture"`. To handle a new item, add an item or a prompt there and reload the kiosk. No training needed.
- **Teach it:** corrections in **Review & teach** are stored as examples. The kiosk recognises that object from then on, within about 15 seconds. Remove examples under **Station & AI**.
- **Thresholds** in `config.json`: `auto_scan_threshold` and `auto_scan_frames` (when it scans by itself), `manual_scan_min` (below this it asks the visitor to pick a bin), `teach_similarity`.

Test on 24 photos: old MobileNet ~5 right, **MobileCLIP-S0 22 right (24 of 24 bins)**, including towels with printed pictures.

## Project files

| Part | Where |
|---|---|
| Kiosk | `app/web/kiosk.html`, `kiosk.css`, `kiosk.js` (wiring) and `app/web/kiosk/` (state, strings, camera loop, scan logic, screens, visit QR, staff menu) |
| AI | `app/web/ai.js` (model and libraries in `app/web/public/vendor/`, served as-is) |
| Staff console | `app/web/console.html`, `console.css`, `console.js` |
| Wallet | `app/web/wallet.html`, `wallet.js` |
| Shared helpers | `app/web/common.js` |
| Rules, languages, locations, shops | `app/config.json` |
| Backend | `app/server.py` (start-up) and `app/backend/` (database, scans, visits, wallet, stats, routes; Python standard library only) |
| Build | `vite.config.js`, `package.json`; output in `app/dist/` (not in git) |
| Data | `app/data/recycle_smart.db` (SQLite) |

API: `GET /api/config`, `GET|POST /api/scans`, `POST /api/scans/{id}/correct|confirm`, `GET /api/examples`, `DELETE /api/examples/{id}`, `GET /api/stats?days=1|7|30&sim=0|1`, `GET|POST /api/settings`, `POST /api/heartbeat`, `POST|DELETE /api/demo-data`, `POST /api/wallets`, `GET /api/wallets/{id}`, `GET /api/visits/{token}`, `POST /api/claim`, `POST /api/redeem`.

## Known limits

- Dirty, crushed or half-hidden items get lower confidence; those go to the visitor picker and the review list.
- LEDs are on-screen only. Real GPIO LEDs would hook into `create_scan` in `app/backend/scans.py`.
- The console has no login; fine for a local demo, not for deployment.
- Partner shops in `config.json` are samples.
- Next: run on a Raspberry Pi 5 in Chromium kiosk mode, or fine-tune YOLO on TACO / TrashNet.
