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

## Core Features
- **Live Verification & Anti-Spoof Check:** Flags screen photos and unrelated uploads using server-side Gemini checks.
- **Jurisdiction-Aware Routing:** Separates immediate MSEDCL power-outage reporting from PMC/PCMC municipal complaint flows.
- **4-Tier SLA Escalation Tracker:** Adaptive timelines with citizen confirmation, Gemini-drafted escalation notices, and shareable PNG cards.
- **Bilingual & Voice Intake:** English/मराठी UI with multilingual voice input and GPS ward matching.
  
## Tech Stack
- **Frontend:** React 19, Vite 8, TypeScript, Tailwind CSS v4, HTML5 Canvas, Web Speech API
- **Backend & AI:** Node.js 24, Express (`server.ts`), `@google/genai`, OpenStreetMap Nominatim
- **Deployment:** Docker (`node:24-slim`) on Google Cloud Run (`asia-south1`, `--max-instances 5`)


*(Secrets are excluded via `.gitignore`, `.dockerignore`, and `.gcloudignore`; Cloud Run uses server-side environment variables.)*


## License & Usage
© 2026 Sneha Gupta. All rights reserved.

This repository is made public strictly for hackathon judging and review. Unauthorized copying, redistribution, modification, or commercial use of this code or its contents is not permitted without explicit written permission.
