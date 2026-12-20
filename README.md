# NagarSetu (नगरसेतू)

A centralized, mobile-first bilingual (**English & Marathi**) platform for **ground-level local issues** across **Pune (PMC)**, **Pimpri-Chinchwad (PCMC)**, and **Mahavitaran (MSEDCL)**—covering everyday street- and ward-level grievances like garbage overflow, potholes, water leaks, clogged drains, streetlight failures, footpath encroachments, and local power outages.

- **Live App:** https://nagarsetu-499084682163.asia-south1.run.app/
- **Event:** Gemini 4 — Idea Sprints: Road to MVP (GDG Pune & GDG Cloud Pune, Coditas, Pune — Dec 19, 2026)

## How to Test
1. **Desktop / Indoor Testing:** Open the live link and enable **Judge Demo Mode (Sample Upload)** to bypass live rear-camera capture while running the full Gemini verification flow.
2. **Test Anti-Spoof Guard:** Upload a photo of another screen or an unrelated image to see Gemini block it with a *Visual Inspection Note*.
3. **Test Routing & Language:** Toggle **English / मराठी** in the header, submit a sample issue (or inspect seeded Marathi demo tickets), and use the ticket check-in prompt to trigger a live Gemini-drafted escalation notice and downloadable PNG escalation card.

## Problem & Solution
Citizens currently deal with fragmented portals, language barriers, fake or recycled uploads, and unclear escalation steps—plus power outages follow a different flow than municipal complaints. NagarSetu unifies reporting across **Pune (PMC), Pimpri-Chinchwad (PCMC), and MSEDCL jurisdictions** into one verified capture-to-escalation workflow.

## Key Engineering & AI Highlights
- **Dual-Frame Spoof Guard:** Keeps live capture off until clicked and splits each photo into an `800px` (`0.7` JPEG) GPS/timestamp-watermarked storage thumbnail and a sharp, un-watermarked `1280px` (`0.92` JPEG) forensic frame sent to Gemini to inspect moiré grids, screen glare, bezels, and relevance before issuing a verdict.
- **Server-Side Gemini & Fallback:** All AI calls run inside Express (`GEMINI_API_KEY` stays off the client), using `gemini-4-hydrogen` with automatic retry and fallback to `gemini-3.1-flash-lite` on `503` errors.
- **GPS Matching & 24-Hour Gate:** Maps live coordinates to the nearest ward via Haversine distance (seeded with sample pilot wards for the MVP and structured to expand across PMC and PCMC), enriched with OpenStreetMap Nominatim and manual fallback, plus a 24-hour waiting check for routine issues while highlighting live-hazard emergency guidance.
- **Local Jurisdiction Routing:** MSEDCL power outages start at **Tier 0** (lineman, missed call, 1912, SMS); PMC/PCMC municipal issues start at **Tier 1** official portals, WhatsApp channels, and helplines.
- **Citizen-Confirmed 4-Tier SLA Tracker:** Adaptive SLA deadlines keep future tiers locked until citizen confirmation triggers Gemini-drafted escalation notices, alongside ward duplicate alerts and Canvas PNG accountability cards.
- **Bilingual & Voice Intake:** Global English/मराठी UI switcher plus Marathi/Hindi/English text and Web Speech API voice input.

## Tech Stack
- **Frontend:** React 19, Vite 8, TypeScript, Tailwind CSS v4, HTML5 Canvas, Web Speech API
- **Backend & AI:** Node.js 24, Express (`server.ts`), `@google/genai`, OpenStreetMap Nominatim
- **Deployment:** Docker (`node:24-slim`) on Google Cloud Run (`asia-south1`, `--max-instances 5`)


*(Secrets are excluded via `.gitignore`, `.dockerignore`, and `.gcloudignore`; Cloud Run uses server-side environment variables.)*


## License & Usage
© 2026 Sneha Gupta. All rights reserved.

This repository is made public strictly for hackathon judging and review. Unauthorized copying, redistribution, modification, or commercial use of this code or its contents is not permitted without explicit written permission.
