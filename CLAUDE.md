# Recycle Smart v2 — CMU Zero-Waste Hackathon 2026

## What this project is
Our team's entry for the **CMU Zero-Waste Hackathon 2026**. We are building **Recycle Smart v2**: a **100% mobile application** that helps tourists sort their waste correctly. The user photographs an item, the AI says what it is and which bin it goes in, a map guides them to the nearest matching bin, and they can report a problem at that bin.

**v2 replaces the v1 concept.** v1 was a camera station mounted above bins (kiosk, LEDs, Raspberry Pi). That is dropped. There is **no hardware, no auto-sorting bin, no station**. The app works with the ordinary bins that already exist. The v1 code and docs stay on the `v1` / `main` branches.

**For the prototype** the mobile app is built as a **web app shown in a phone-sized viewport** (it must work in a phone browser and be installable later as a real app, e.g. PWA or wrapper).

**The problem:** tourists at destinations like Doi Suthep, Nimman, the Old City and the Night Bazaar don't know local sorting rules, can't read Thai signs, can't find a bin, or are in a hurry. Recyclables end up mixed with general waste, get contaminated, and go to landfill or open dumps. Full or broken bins make it worse and nobody tells the operator. Thailand produced ~27M tons of waste in 2023 and recycled only ~19%. A plastic bottle can take ~450 years to break down.

## Competition tracks
The competition has three tracks, all about tourism and waste (teams don't have to pick one when applying):
- **Track 1 – Digital & Waste-Smart Tourism:** use digital technology (AI, apps, data analytics, recommendation systems, AR) to improve the tourist experience while tracking, reducing and managing waste in tourism efficiently. **← Our main track.**
- **Track 2 – Community-Based & Smart Waste Solutions:** innovations that raise income and create value for local communities through local products, culture and the creative economy, using digital technology to connect communities with tourists and support community-led waste management at tourist sites.
- **Track 3 – Tourism Entrepreneurship & Waste Innovation:** develop tourism products, services or business models that create economic value and can grow into a real business, using IT and innovation to solve waste problems. **← Our business model fits here.**

Optional rewards (points spent at local shops) touch Track 2.

## The v2 user flow (core of the product)
1. **Scan.** The user takes a **photo** (still capture, **not** real-time video, so the AI gets a sharp frame and is more accurate). Result screen: item name, confidence, big bin colour and icon. If confidence is low, ask the user to pick the bin or retake the photo.
2. **Find the bin.** A map (Leaflet + OpenStreetMap) shows the user's position and the nearest bin that accepts that waste type, with distance and a "Directions" link that opens Google Maps for turn-by-turn.
3. **Report a problem.** At a bin the user reports an issue: full, broken, missing, dirty, or wrong bin type. Optional photo and note. Location is filled in automatically. Reports show up on the staff dashboard with a status (open / in progress / resolved).

## Design decisions (already agreed — don't change without asking)
- **100% mobile app, no hardware.** No LEDs, no Raspberry Pi, no camera station, no moving parts. Ordinary bins only.
- **Capture, not real-time.** Scanning is one photo per item.
- **Three bin types:** RECYCLE (yellow: bottles, cans), ORGANIC (green: food, peels), GENERAL (blue: everything else). Colors follow Thai bin conventions. A bin location on the map lists which types it accepts.
- **Language-free UI:** icons and colors first, text second. Support at least TH / EN / CN / KR.
- **Prototype = web app in a phone viewport** (mobile-first layout, touch-sized controls, works on a real phone via the local network).
- Every scan and every report is logged (material, confidence, location, time) for a dashboard.
- Rewards (QR/points/partner shops) are an optional stretch. Don't build them before the three core flows work.

## What the prototype must show (MVP)
1. Photo capture (camera or gallery) → classify into one of the 3 bins with a confidence score.
2. A full-screen result (bin color, icon, item name, "Find nearest bin" button).
3. A map with bin locations (seed data for the demo area), the user's position, the nearest matching bin and a route/directions link.
4. A report form for a bin problem (type, optional photo and note, auto location), saved to the database.
5. A simple staff web dashboard: scans per material, bin map with status, list of open reports.
6. (Stretch) Points and partner-shop rewards.

Demo flow to aim for: photograph a bottle → "PLASTIC BOTTLE 96% → RECYCLE BIN" → map shows nearest yellow bin 80 m away → user arrives, sees it is full → reports "bin full" → dashboard shows the new report.

## Suggested stack (adjust if the team prefers)
- **App (prototype):** Vite web app, mobile-first, shown in a phone-sized viewport; PWA-ready.
- **Vision:** reuse the v1 in-browser MobileCLIP-S0 first (offline, prompt-based, in `app/config.json`). If accuracy needs it, fine-tune YOLO/a classifier on trash datasets and serve it from the backend. One still image per scan makes a heavier model affordable.
- **Map (agreed 2026-12-02, changed same day):** Leaflet with OpenStreetMap tiles. **No Google Maps API, no API keys, no billing** (the team does not want to risk charges). The "Directions" button is only a link to Google Maps. Show the OSM attribution on the map. A walking route is not drawn (it would need a routing service); the map shows a straight line and a straight-line estimate.
- **Bin locations:** real data only: imported from OpenStreetMap (`app/tools/import_osm_bins.py`) and added/edited by staff in the console. No made-up bins.
- **Classification (agreed):** in-browser MobileCLIP-S0 on the captured photo, no cloud fallback. **Storage (agreed):** SQLite via the Python server.
- **Backend/DB:** the existing Python server + SQLite, with new tables for bins and reports. Move to FastAPI/Postgres only if needed.
- **Dashboard:** web app with charts (Chart.js / Recharts); the v1 console is the starting point.
- Keep it runnable offline on one laptop for the demo (map tiles may need internet; cache or fall back to a static map image).

## Team
- 3 Software Engineering members: programming, web/app, databases, AI vision prototypes.
- 1 MMIT member: business, management, information systems, basic EIA.
- Day (team lead / idea owner): web & app development, database design, UI/UX.

## Business model (for the pitch)
- Municipalities, tourist sites, malls and hotels subscribe to the **operator dashboard**: bin map and status, citizen/tourist problem reports, scan data per material and location (ESG and green-tourism reporting). No hardware to buy or maintain, so it scales cheaply.
- Partner shops pay a small fee to offer rewards and get eco-minded customers (optional).
- Better sorting and faster bin maintenance mean cleaner recyclables, which can be sold, giving the community income.

## Existing assets in this folder
- `app/`: the mobile app (`app/web/app.*`, `app/web/mobile/`), staff console, Python backend and in-browser AI. The v1 kiosk is removed on `v2` (still on `main` / `v1`). The wallet and points are a v1 leftover (optional stretch).
- `media/Recycle_Smart_Simulation.mp4`, `media/Recycle_Smart_Concept.png`, `media/Recycle_Smart_ZeroWaste.mp4`: **v1 station concept**, outdated for v2. Don't use in v2 material without redoing them.
- `docs/`: competition forms and business-model docs (written for v1; update where they mention the station).

## References
- Ultralytics YOLO docs (training, export): https://docs.ultralytics.com
- TACO trash dataset (trash in the wild): http://tacodataset.org — https://github.com/pedropro/TACO
- TrashNet dataset: https://github.com/garythung/trashnet
- Roboflow Universe (search "garbage classification" for ready datasets): https://universe.roboflow.com
- Leaflet: https://leafletjs.com — OSM tile usage policy: https://operations.osmfoundation.org/policies/tiles/
- OpenStreetMap / Overpass API (bin import): https://www.openstreetmap.org — https://wiki.openstreetmap.org/wiki/Overpass_API
- Thailand Pollution Control Department (waste statistics): https://www.pcd.go.th
- Application form: https://docs.google.com/forms/d/e/1FAIpQLSeJwEsyFdvktOjtsb0ebOIMsYfKDuDctfHerY3UKj18awc6eA/viewform

## Working notes for Claude
- Work on the `v2` branch. Don't change v1 behaviour on `main` / `v1`.
- Prioritise a working end-to-end demo (scan → map → report) over model accuracy. Get the existing model running on photos first, then improve.
- Map detailed classes (bottle, can, cup, bag, peel, food…) to the 3 bins in one config file so it's easy to change.
- Any data shown on the dashboard or map before real use (bins, scans, reports) must be labelled "simulated" / "sample".
- Design mobile-first; test in a phone-sized viewport.
- The team communicates in Thai and English; code and comments in English.
