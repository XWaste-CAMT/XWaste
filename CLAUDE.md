# Recycle Smart — CMU Zero-Waste Hackathon 2026

## What this project is
Our team's entry for the **CMU Zero-Waste Hackathon 2026**. We are building **Recycle Smart**: an AI camera station mounted above ordinary waste bins at tourist spots. A visitor holds an item up to the camera, the AI identifies the material, the screen shows which bin it goes in (big colors and icons, so it works in any language), and an LED lights up on the correct bin.

**The problem:** tourists at destinations like Doi Suthep, Nimman, the Old City and the Night Bazaar don't know local sorting rules, can't read Thai signs, or are in a hurry. Recyclables end up mixed with general waste, get contaminated, and go to landfill or open dumps. Thailand produced ~27M tons of waste in 2023 and recycled only ~19%. A plastic bottle can take ~450 years to break down.

## Competition tracks
The competition has three tracks, all about tourism and waste (teams don't have to pick one when applying):
- **Track 1 – Digital & Waste-Smart Tourism:** use digital technology (AI, apps, data analytics, recommendation systems, AR) to improve the tourist experience while tracking, reducing and managing waste in tourism efficiently. **← Our main track.**
- **Track 2 – Community-Based & Smart Waste Solutions:** innovations that raise income and create value for local communities through local products, culture and the creative economy, using digital technology to connect communities with tourists and support community-led waste management at tourist sites.
- **Track 3 – Tourism Entrepreneurship & Waste Innovation:** develop tourism products, services or business models that create economic value and can grow into a real business, using IT and innovation to solve waste problems. **← Our business model (station subscriptions, partner-shop rewards, selling sorted recyclables) also fits here.**

Our rewards program (points spent at local shops) also touches Track 2.

## Design decisions (already agreed — don't change without asking)
- **No moving parts.** Normal bins plus one station on a pole: camera, screen, Raspberry Pi, and an LED strip on each bin. Cheap and buildable for a hackathon. We dropped the original concept of a mechanical sorting machine.
- **Three bins:** RECYCLE (yellow: bottles, cans), ORGANIC (green: food, peels), GENERAL (blue: everything else). Colors follow Thai bin conventions.
- **Language-free UI:** icons and colors first, text second. Support at least TH / EN / CN / KR.
- Every scan is logged (material, confidence, location, time) for a dashboard.
- Rewards: the tourist scans a QR code on the screen to get points they can spend at local partner shops.

## What the prototype must show (MVP)
1. Live camera feed → classify the held-up item into one of the 3 bins with a confidence score.
2. A full-screen result UI (bin color, icon, item name, arrow to bin).
3. Simulated LED output (on-screen lights are fine; real GPIO LEDs are a bonus).
4. Each scan saved to a database.
5. A simple web dashboard: counts per material, per location, over time.
6. (Stretch) QR → points page on mobile.

Demo flow to aim for: show bottle → "PLASTIC BOTTLE 96% → RECYCLE BIN" → bin lights → +10 points → dashboard updates.

## Suggested stack (adjust if the team prefers)
- **Vision:** Ultralytics YOLO (v8/v11), fine-tuned on trash datasets; run on a laptop webcam first, then a Raspberry Pi 5 (export to NCNN/ONNX for speed).
- **Station app:** Python (OpenCV + YOLO) with a web UI (React/Next.js or plain HTML) over WebSocket, or all in one Python app.
- **Backend/DB:** FastAPI + SQLite/Postgres (or Supabase) for scan logs and points.
- **Dashboard:** web app with charts (Chart.js / Recharts).
- Keep it runnable offline on one laptop for the demo.

## Team
- 3 Software Engineering members: programming, web/app, databases, AI vision prototypes.
- 1 MMIT member: business, management, information systems, basic EIA.
- Day (team lead / idea owner): web & app development, database design, UI/UX.

## Business model (for the pitch)
- Station rental or subscription for tourist sites, malls, hotels and municipalities, with the dashboard included (ESG and green-tourism reporting).
- Partner shops pay a small fee to offer rewards and get eco-minded customers.
- Correctly sorted recyclables can be sold, giving the community income.

## Existing assets in this folder
- `media/Recycle_Smart_Simulation.mp4`: 50 s animated simulation with sound effects (the demo story).
- `media/Recycle_Smart_Concept.png`: concept image of the redesigned station.
- `media/Recycle_Smart_ZeroWaste.mp4`: earlier text-based explainer video.

## References
- Ultralytics YOLO docs (training, export to Raspberry Pi): https://docs.ultralytics.com
- YOLO on Raspberry Pi guide: https://docs.ultralytics.com/guides/raspberry-pi/
- TACO trash dataset (trash in the wild): http://tacodataset.org — https://github.com/pedropro/TACO
- TrashNet dataset: https://github.com/garythung/trashnet
- Roboflow Universe (search "garbage classification" for ready datasets): https://universe.roboflow.com
- Raspberry Pi camera software: https://www.raspberrypi.com/documentation/computers/camera_software.html
- Thailand Pollution Control Department (waste statistics): https://www.pcd.go.th
- Application form: https://docs.google.com/forms/d/e/1FAIpQLSeJwEsyFdvktOjtsb0ebOIMsYfKDuDctfHerY3UKj18awc6eA/viewform

## Working notes for Claude
- Prioritise a working end-to-end demo over model accuracy. Get a pretrained model running first, then fine-tune.
- Map detailed classes (bottle, can, cup, bag, peel, food…) to the 3 bins in one config file so it's easy to change.
- Any data shown on the dashboard before real scans exist must be labelled "simulated".
- The team communicates in Thai and English; code and comments in English.
