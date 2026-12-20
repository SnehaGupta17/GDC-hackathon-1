# NagarSetu (नगरसेतू) — Design & Architecture Document

## 1. Overview

**NagarSetu (नगरसेतू)** is a mobile-first Civic Grievance & Resolution Assistant built for **Pune** and **Pimpri-Chinchwad (PCMC)** citizens. It prevents fraudulent or AI-generated photo submissions via an in-app live camera workflow, stamps GPS and timestamp verification banners directly onto captured evidence, accepts multilingual text and voice input (Marathi, Hindi, English), and routes complaints through a server-side Gemini endpoint to **Pune PMC**, **PCMC**, or **MSEDCL** with structured SLA guidance.

---

## 2. Core Features

### A. Navigation & Responsive Layout
- **Two Main Navigation Tabs**:
  1. **Report Issue** — End-to-end photo capture, geolocation tagging, multilingual voice/text input, and AI verification/routing.
  2. **SLA Escalation Tracker** — Persistent list of submitted grievances with authority filters, status badges, and structured placeholders for countdown timers and escalation cards.
- **Mobile-First Ergonomics**: Compact sticky top bar (`56px`) + fixed thumb-zone bottom tab bar (`56px`, mobile only) keeping total sticky chrome under 15% of mobile viewport height, while expanding cleanly into a two-column `max-w-6xl` workspace on desktop.

### B. Anti-Fake Live Capture Mode (Default — Strictly On-Demand)
- Standard gallery file uploads are **disabled by default** to deter fake or AI-generated civic imagery.
- The camera stays completely **off** on page load, on tab switch, and after retake/reset until the user explicitly clicks **Open Live Camera**.
- Uses `navigator.mediaDevices.getUserMedia` preferring the rear environment lens (`video: { facingMode: { ideal: 'environment' } }`) on smartphones with automatic `{ video: true }` webcam fallback on desktops/laptops.
- Renders a `playsInline` + `muted` HTML5 `<video>` viewfinder with both **Capture Live Photo** and **Close Camera** controls.
- Strictly stops all `MediaStreamTrack` instances immediately on capture, on clicking **Close Camera**, on toggling **Judge Demo Mode (Sample Upload)** ON, on tab switch, and on unmount.
- Displays a clear inline error state pointing directly to **Judge Demo Mode (Sample Upload)** if camera permission is denied or unavailable.

### C. GPS-First Ward Detection, Manual Fallback & Synced HTML5 Canvas Watermark
- **Primary Mode — Automatic GPS Detection (No Static Default)**: Starts in `"Detecting location from GPS..."` (never pre-selecting a static default) and requests fresh coordinates (`{ enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }`) on initial load and whenever the user taps **Refresh GPS**.
- **Haversine Coordinate-to-Ward Matching & Optional Street Enrichment**: Uses `/src/utils/localityMatcher.ts` against the 6 centralized Pune PMC / PCMC reference coordinates in `/src/config/appConfig.ts` (**Wadgaon Sheri, Shivajinagar, Kothrud → Pune PMC**; **Dighi, Bhosari, Hinjewadi → PCMC**) to lock immediately onto the nearest Locality (English + Marathi), Authority, Ward Office label, proximity distance (`~X.X km from ward center`), and live coordinates in a read-only **`GPS LOCKED`** card. Asynchronously calls `GET /api/reverse-geocode?lat=...&lng=...` (OpenStreetMap Nominatim with custom `User-Agent` and 4s timeout) to display the detected street/sub-area line when available without ever blocking routing.
- **Manual Fallback Mode**: If GPS is unsupported, denied, times out, or the user taps **`GPS inaccurate? Select manually`**, reveals a calm inline explanation and a clean 6-locality dropdown starting on **`"— Select Pune / PCMC locality —"`** (requiring a selection before enabling **Verify & Route Complaint**). Selecting an area immediately tags the source as **`MANUAL LOCALITY`** (setting coordinates to `null` so blank/null coordinates are never printed) while keeping **Refresh GPS** available to switch smoothly back to **`GPS LOCKED`**.
- **Dual-Resolution HTML5 Canvas Pipeline & Instant Re-Stamping (`/src/utils/watermarkCanvas.ts`)**: Generates two outputs in React state on every capture (live camera or Judge Demo Mode upload):
  1. **`forensicImage`** (max `1280px` wide, JPEG quality `0.92`, captured BEFORE drawing any watermark banner) — kept strictly in memory and sent to `POST /api/verify-complaint` so moiré interference, LCD/OLED pixel grids, bezels, and screen glare remain sharp and unmasked for Gemini spoof auditing.
  2. **`watermarkedThumbnail`** (max `800px` wide, JPEG quality `0.7`) — stamped with a crisp semi-transparent verification banner showing `NagarSetu · <Locality> · <Ward>`, exact local date/time (`en-IN`), either **`GPS LOCKED · <lat>, <lng>`** or **`Manual Locality · <Ward>`**, and the **`LIVE VERIFIED`** or **`DEMO SAMPLE`** badge, used for UI preview, download, and `localStorage` tickets. If location changes after capture, re-stamping regenerates the thumbnail directly from the sharp in-memory `forensicImage`.
- Preview controls include **Retake Photo** (returns to the off-by-default camera card or upload picker without auto-starting the camera) and a compact **Download Watermarked Photo** button for easy PMC/PCMC WhatsApp attachment.

### D. Judge Demo Mode (Sample Upload) & Photo Validation
- Controlled by a discrete footer toggle switch labeled **Judge Demo Mode (Sample Upload)** (OFF by default).
- When turned ON, stops any active camera tracks immediately and unlocks a sample file upload picker routed through the exact same compressed canvas watermark pipeline stamped **`DEMO SAMPLE`**.
- When toggled back OFF, automatically clears any unsubmitted **`DEMO SAMPLE`** photo so strict live mode cannot accidentally submit a gallery upload.
- **Clickable Photo Validation**: **Verify & Route Complaint** uses `aria-disabled` (visually inactive when no photo is present, yet clickable) and maintains a cleanly separated `photoValidationError` state so clicking without a photo blocks submission and shows inline guidance right next to both the photo card and submit button.

### E. Multilingual Voice & Text Intake
- Complaint description textarea paired with a compact language selector:
  - **Marathi (`mr-IN`)**
  - **Hindi (`hi-IN`)**
  - **English (`en-IN`)**
- Integrates browser `SpeechRecognition` / `webkitSpeechRecognition` (`continuous: false`) with live interim feedback and a clean inline fallback message when unsupported in the user's browser.

### F. Mandatory 24-Hour Gate, Server-Side Gemini Spoof Guard & Verified Authority Routing
- **Mandatory 24-Hour Confirmation Gate (`/src/components/WaitConfirmationGate.tsx`)**: Positioned directly above **Verify & Route Complaint** with the required checkbox (*"I confirm I have waited at least 24 hours for routine resolution before raising this complaint."*) and emergency exception helper note for live electrical hazards or burst water mains. While unchecked, **Verify & Route Complaint** is disabled and a calm patience notice card appears beneath it.
- **Server-Side Gemini Endpoint, High-Thinking Verification & Model Transparency**: `POST /api/verify-complaint` keeps `GEMINI_API_KEY` strictly server-side, invoking primary model **`gemini-4-hydrogen`** with **`thinking_level: "high"`** (`GEMINI_CONFIG.verificationThinkingLevel`) specifically for forensic spoof auditing (while keeping `thinking_level: "low"` for escalation notice drafting), with automatic retry and seamless fallback to **`gemini-3.1-flash-lite`** on HTTP `503` high-demand errors. Both blocked and verified responses return top-level `modelUsed` and `usedFallbackModel`, logged server-side and displayed in the UI footer/header badge.
- **Strict Forensic AI Authenticity & Spoof Guard**: Analyzes the sharp un-watermarked `forensicImage`, selected locality, and Marathi/Hindi/English text together using an inspect-before-deciding JSON schema (`moireOrPixelGrid`, `screenGlareOrBacklight`, `visibleDeviceEdgeOrUI`, `aiGeneratedOrUnrelated`, `visualInspectionNote`, `rejectionHeadline`, `authenticityVerdict`, `rejectionReason`). A deterministic server-side rule forces `authenticityVerdict: "REJECTED"` if **any** of the four boolean spoof flags is `true`, blocking ticket creation and rendering a prominent red **AI Authenticity & Spoof Guard · Submission Blocked** card with the headline, reason, **Visual Inspection Note:** callout, queue cleanliness reminder, **Retake Live Civic Photo** button (returns to off-by-default camera card), and exact `modelUsed` badge (fully localized in English & Marathi). Genuine dark/blurry real-world shots with zero screen artifacts receive `NEEDS_REVIEW`, while clear civic photos display the green **Gemini Authenticity Verified** badge.
- **6 Strictly Separated Categories & 3 Effort-Based SLA Tracks (Centralized in `/src/config/appConfig.ts`)**:
  - *Fast-Fix Daily Issues* (`Apartment / Home Power Outage`, `Solid Waste / Garbage`): Tier 0 (24–48 hrs direct fix) → Tier 1 (3 days dept clearance) → Tier 2 (3 days Ward Officer & Nagarsevak) → Tier 3 (MLA on Day 8+)
  - *Medium-Repair Issues* (`Streetlight Issue`, `Minor Water / Drainage`): Tier 0 (48 hrs inspection) → Tier 1 (5 days dept repair) → Tier 2 (4 days Ward Officer & Nagarsevak) → Tier 3 (MLA on Day 11+)
  - *Heavy Civil Work* (`Roads / Potholes`, `Major Pipeline`): Tier 0 (48 hrs site visit & safety barricade) → Tier 1 (7 days work order) → Tier 2 (5 days Nagarsevak budget push) → Tier 3 (MLA on Day 14+)
- **Exact Category & Locality Routing Logic**:
  - **A) `Apartment / Home Power Outage` (Mahavitaran / MSEDCL — all localities, starts at `Tier 0`)**:
    - **Tier 0 FIRST at top**: Local MSEDCL Sub-Station / Lineman placeholder card (`+91 98220 XXXXX`, **Call Technician Now**) plus three instant one-tap channels: **Missed Call Auto-Register** (`tel:02250897100`), **24x7 Toll-Free Helpline** (`tel:1912` + alternates `19120, 1800-212-3435, 1800-233-3435`), and **Instant SMS** (`sms:9930399303?body=NOPOWER%20<12-digit%20Consumer%20Number>`).
    - **Tier 1**: **Open Official Portal** (`https://wss.mahadiscom.in/wss/wss?Lang=English&uiActionName=getServiceRequestConsumerDetailsLink`), copyable portal dropdown category badge, and **Send via Official Email**.
  - **B) Municipal Issues (`Streetlight Issue`, `Solid Waste / Garbage`, `Minor Water / Drainage`, `Roads / Potholes`, `Major Pipeline` — starts directly at `Tier 1`, no personal technician phone at Tier 0)**:
    - **PCMC Areas (`Dighi`, `Bhosari`, `Hinjewadi`)**: **Open Official Portal** (`https://grievance.pcmcindia.gov.in:8443/Grievance/citizen/` + copyable dropdown badge), **Send via WhatsApp** (`https://wa.me/919922501450` pre-filled with Gemini draft + Sarathi Full Name & Address note), and **Send via Official Email**.
    - **PMC Areas (`Shivajinagar`, `Kothrud`, `Wadgaon Sheri`)**: **Open Official Portal** (`https://complaint.pmc.gov.in/?language=en` + copyable dropdown badge), **Send via WhatsApp** (`https://wa.me/919689900002` pre-filled with Gemini draft + inline **Download Watermarked Photo** button & photo/name/email note), **24x7 Toll-Free Call** (`tel:18001030222`), and **Send via Official Email**.
  - **C) Tier 2 & Tier 3 Escalation Steps**: Stored on every ticket with safe placeholder official numbers (`+91 98220 XXXXX (Sample)`) for Ward Officer & Local Nagarsevak (Tier 2) and Local MLA (Tier 3).
- **Bilingual Formal Complaint Drafts**: Crisp formal grievance letters in both English and Devanagari Marathi with English/Marathi toggle, **Side-by-Side** comparison, and one-tap **Copy Official Text** showing a **Copied!** toast.

### G. Citizen-Driven Escalation Lifecycle, Locked Tiers & SLA Accountability Tracker
- **Strict Active-Tier-Only Unlock (Both Tabs)**:
  - On BOTH the post-verification Result Card (**Report Issue** tab) and every ticket card in **SLA Escalation Tracker**, **only the currently active tier** exposes live action buttons (Call / Missed Call / SMS / Official Portal / WhatsApp / Email / Copy).
  - **`Apartment / Home Power Outage` (MSEDCL)**: Starts active at **Tier 0** (Lineman / Sub-Station contact + Missed Call `02250897100` + 24x7 Helpline `1912` + Instant SMS `9930399303`). Locked roadmap preview below: **Tier 1** (Mahavitaran WSS Portal) → **Tier 2** (Ward Officer & Local Nagarsevak) → **Tier 3** (Local MLA).
  - **Municipal Issues (PCMC / PMC — Streetlight Issue, Solid Waste / Garbage, Minor Water / Drainage, Roads / Potholes, Major Pipeline)**: Starts active directly at **Tier 1** (Official Municipal Portal + WhatsApp + Email + PMC `18001030222` toll-free & inline photo download for PMC; **no personal technician phone at Tier 0**). Locked roadmap preview below: **Tier 2** (Ward Officer & Local Nagarsevak) → **Tier 3** (Local MLA).
  - Upcoming tiers render as a crisp muted **Locked Roadmap Preview** with a Lock icon, authority role, SLA window, 1-line next-step description, and **no active buttons**. Passed tiers render as collapsed/muted **`Missed SLA · Escalated`** history steps.
- **Persistent State (`localStorage`)**: Persists all verified citizen tickets, `lifecycleStatus` (`'active' | 'awaiting_checkin' | 'resolved'`), `passedTiers`, `tierStartedAt`, `tierDeadlineAt`, cumulative breached SLA hours, generated escalation notices / Tier 3 reminders, `resolvedAt`, and optional `resolutionNote` across reloads (`nagarsetu_civic_complaints_v1`).
- **Pre-Loaded Dighi Ward Sample Seed Ticket (Tier 1)**: On first load (`nagarsetu_seed_initialized_v1`), seeds one realistic open sample ticket (`NS-2026-1042` — uncollected garbage cluster in **Dighi, PCMC**) starting directly at **Tier 1** (Official PCMC Portal & WhatsApp — no personal technician phone) with a clean SVG watermarked thumbnail stamped with GPS (`18.61860° N, 73.87320° E`), local timestamp, and `DEMO SAMPLE`.
- **Active-Only Duplicate Cluster Detection**: Automatically detects whenever **2 or more ACTIVE (unresolved)** tickets exist in the same Pune/PCMC locality, rendering a prominent **Detect Duplicate Cluster** banner with affected locality counts, interactive focus filtering, and card-level cluster priority badges.
- **Visual Progress Bar & Persisted Live Countdown**:
  - Dynamically displays a 4-step bar (`Tier 0 → Tier 1 → Tier 2 → Tier 3`) for MSEDCL outages and a 3-step bar (`Tier 1 → Tier 2 → Tier 3`) for Municipal issues, clearly distinguishing Passed, Active, Check-In Due, Locked, and Resolved states.
  - Computes remaining SLA time strictly from persisted `tierStartedAt` and `tierDeadlineAt` timestamps, halting immediately when a ticket enters `'awaiting_checkin'` or `'resolved'`.
- **Early Resolution Control (`Mark as Resolved`) & Filter Switcher**:
  - Every active ticket offers a prominent green **Mark as Resolved** button that opens a lightweight inline confirmation box (no `window.prompt` or `window.alert`) with an optional quick resolution note input and **Confirm Resolved** button.
  - Clean top filter switcher (**`Active (count)` | `Resolved (count)` | `All (count)`**) defaulting to **`Active`** so resolved complaints move out of the active queue while remaining inspectable under **Resolved** / **All** with their saved resolution note and timestamp.
- **Deadline Check-In Prompt (`Resolved vs. Escalate`) — No Silent Auto-Jump**:
  - Tickets never silently auto-advance when an SLA countdown hits `0`. Reaching `0` (or clicking **`Simulate SLA Deadline Reached`** for live demo testing) sets persisted `lifecycleStatus: 'awaiting_checkin'` and reveals an interactive check-in card asking:
    *"The SLA deadline for [Current Tier] has ended. Has your issue been resolved?"*
  - Citizens choose either **Yes, Mark Resolved** (green, with optional note) or **No, Escalate to Tier [Next]** (amber/red), which immediately locks the completed tier as `'Missed SLA · Escalated'`, unlocks the next tier with its fresh SLA deadline, and calls `POST /api/generate-escalation` live (`gemini-4-hydrogen` low-thinking + automatic retry + `503` fallback to `gemini-3.1-flash-lite`) citing exact GPS coordinates, submission timestamp, elapsed SLA hours/days, duplicate cluster count, and prior unresolved tiers.
  - If the Gemini request fails, the unlocked tier progression is **never reverted**; a clean inline error banner with a **Retry Notice** button retries the notice draft in place.
  - Every generated Escalation Notice exposes **Send Escalation via Email** (`mailto:`), **Share Accountability Alert** (`https://wa.me/...`), and **Copy Notice** (with **Copied!** confirmation).
  - **Tier 3 Final Tier Edge Case**: At `Tier 3` (Local MLA), there is no Tier 4; the check-in card shows **Yes, Mark Resolved** and **Still Unresolved — Draft Public / MLA Reminder**, generating a final urgent public-accountability MLA follow-up reminder via Gemini.
- **Civic Accountability Summary Strip (Top of SLA Escalation Tracker)**:
  - Compact mobile-responsive 3-card metrics bar displaying:
    1. **Resolution Score**: Total Resolved vs. Active Open Tickets plus formatted average resolution time (`minutes`, `hours/minutes`, or `days`) once at least 1 ticket has been resolved.
    2. **Tier Breakdown**: Live active (unresolved) ticket counts across `Tier 0`, `Tier 1`, `Tier 2`, and `Tier 3`.
    3. **Ward Hotspot Alert**: Prominent warning badge reading **`Clustered Ward Issue — Ready for Tier 3 MLA Dossier`** with affected ward/locality names and open counts whenever 2+ unresolved tickets share a ward (or a calm `"No clustered ward hotspots right now"` status otherwise).
- **Shareable Escalation Notice Card (Pure HTML5 `<canvas>` PNG Generator)**:
  - Renders a **`Preview & Download Escalation Card`** button directly beside Gemini escalation notices whenever a ticket reaches `Tier 2` (Ward Officer & Nagarsevak) or `Tier 3` (Local MLA).
  - Uses pure HTML5 `<canvas>` (`1080×1350` portrait PNG, zero external PDF/html2canvas dependencies), awaits **`Noto Sans Devanagari`** and `document.fonts.ready` before drawing so Marathi Devanagari renders cleanly without tofu boxes, applies safe multi-line word wrapping, and safely embeds the ticket's GPS/timestamp watermarked evidence photo (gracefully handling SVG or missing thumbnails without canvas taint errors).
  - Opens a clean preview modal showing Top Banner (`NAGARSETU · UNRESOLVED CIVIC SLA ESCALATION`, Ticket ID, Ward/Area, Tier 2/3 badge), Evidence Photo, Accountability Timeline (Date Reported, Missed SLA Window, Escalated Authority), wrapped English & Marathi formal summaries, and jurisdiction Footer Tags (`@PCMCIndia`, `@PMCPune`, or `@MSEDCL` + generation timestamp), with **`Download PNG`** saving exact filename **`nagarsetu-escalation-<ticketId>.png`** and **`Close`**.

### H. Global English / मराठी (Marathi) Language Switcher, Seeded Ticket Merge & AI/Voice Sync
- **Header Dropdown & Persistence**: Compact `<select>` language switcher positioned directly to the left of the **View Tracker** / **Report New Issue** button in `AppHeader.tsx` with exact options **English (`en`)** and **मराठी (`mr`)**. Managed via React Context (`/src/context/LanguageContext.tsx`), persisted in `localStorage` (`nagarsetu_lang`), and synced to `document.documentElement.lang`.
- **Complete Pune/PCMC Civic Marathi Dictionary & Full Card/Drawer Localization (`/src/i18n/translations.ts`)**: Translates every visible string across both tabs (navigation, camera capture, GPS/manual locality selector, multilingual voice input, 24-hour gate, locked tiers, Summary Strip, check-in prompts, escalation notices, and PNG card modal). Replaces all `Tier 0–3` labels with `टप्पा ०–३`, formats live Marathi countdown timers with Devanagari numerals (`२दि ०३ ता ४८मि ०४ से`) alongside compact SLA window tags (`(७२तास मुदत)`), and translates every expanded tier card detail (department names, portal names & filing instructions, WhatsApp reminder notes, jurisdiction advisories, MSEDCL instant helpline/SMS copy, SLA roadmap summary lines, and Pune/PCMC Ward Officer, Nagarsevak, and MLA office details).
- **Translated Seeded Tickets & Safe Startup `localStorage` Merge (`/src/utils/sampleSeedTicket.ts`, `/src/utils/complaintStorage.ts`)**: Every seeded ticket returned by `createInitialSeedTickets()` carries natural Pune/PCMC Marathi fields (`titleMr`, `summaryMr`, `addressMr`, `escalationNoteMr`, `wardLabelMr`, `authorityLabelMr`, `departmentNameMr`) while preserving English internal IDs and routing enums. On every app startup, `mergeSeededTicketTranslations()` matches cached `localStorage` tickets by `id` and backfills any missing `*Mr` fields—saving back immediately—without ever overwriting live user progress (`currentTier`, `status`, `lifecycleStatus`, `passedTiers`, `tierStartedAt`, `tierDeadlineAt`, `resolutionNote`, `resolvedAtIso`, or `escalationLetters`).
- **Voice Dictation Auto-Sync**: Switching the global UI language automatically syncs speech recognition to **`mr-IN`** (Marathi) or **`en-IN`** (English) while still allowing manual switching (e.g., to Hindi **`hi-IN`**).
- **Server-Side Gemini Language Propagation**: Both `POST /api/verify-complaint` and `POST /api/generate-escalation` accept allowlisted `lang: 'en' | 'mr'`, instructing Gemini to write civic summaries, spoof-guard explanations, localized category/urgency labels, escalation subjects, and urgency directives in the active UI language while preserving canonical routing enums and **always returning both English and Marathi formal drafts/notices**.

---

## 3. Centralized Configuration & Logging

- **Single Centralized Config (`/src/config/appConfig.ts`)**: Consolidates all routes, verified MSEDCL/PCMC/PMC portal URLs, WhatsApp numbers, 24x7 toll-free/missed-call/SMS helplines, Gemini primary/fallback model names, 6-category SLA schedules, locality & official placeholder mappings, 24-hour gate copy, voice languages, watermark settings, and `localStorage` keys.
- **Structured Logging (`/src/utils/logger.ts`)**: Logs function calls and GenAI requests/responses at info level while recursively stripping inline base64/binary media payloads (`[STRIPPED_MEDIA:...]`).

---

## 4. File Map

| Path | Responsibility |
| --- | --- |
| `/server.ts` | Express server entry point, `/api/verify-complaint`, `/api/generate-escalation`, `/api/reverse-geocode`, `/api/health`, Vite dev middleware & production static serving |
| `/metadata.json` | Frame permissions (`camera`, `microphone`, `geolocation`) and server-side Gemini capability |
| `/src/config/appConfig.ts` | Single centralized config for models, API routes, Nominatim settings, verified portals, helplines, SMS/WhatsApp, 6-category SLAs, localities with lat/lng & ward labels, officials, and 24h gate copy |
| `/src/config/civicDirectory.ts` | Pure authority, starting-tier, and 4-tier directory resolver backed strictly by `appConfig.ts` |
| `/src/types/complaint.ts` | Shared TypeScript interfaces for spoof guard verdicts, location sources, MSEDCL/PCMC/PMC dispatch actions, lifecycle status, SLA timestamps, drafts, escalation notices, and persisted tickets |
| `/src/utils/logger.ts` | Info logger with automatic binary/base64 media stripping |
| `/src/utils/clipboard.ts` | Resilient clipboard copy helper with iframe fallback |
| `/src/utils/localityMatcher.ts` | Haversine distance utility mapping live GPS coordinates to the nearest Pune PMC / PCMC locality & ward |
| `/src/server/geminiClient.ts` | Server-side `@google/genai` client singleton |
| `/src/server/geminiInvoker.ts` | Shared resilient Gemini helper (`gemini-4-hydrogen` with configurable `thinking_level` — `'high'` for spoof verification, `'low'` for escalation notices — plus retries and `503` fallback to `gemini-3.1-flash-lite`) |
| `/src/server/complaintRouterService.ts` | Strict forensic Spoof Guard (4 pixel-level spoof booleans + `visualInspectionNote` + deterministic rejection), 6-category classifier, and bilingual drafting service built on `geminiInvoker` |
| `/src/server/verifyComplaintRoute.ts` | Express input validation, top-level `modelUsed` / `usedFallbackModel` response provenance, and error mapping for `POST /api/verify-complaint` |
| `/src/server/escalationNoticeService.ts` | Live Tier 1–3 formal English/Marathi Escalation Notice & Tier 3 Public/MLA Reminder generator built on `geminiInvoker` |
| `/src/server/generateEscalationRoute.ts` | Express input validation and error mapping for `POST /api/generate-escalation` (including `coordinatesText` and `isFinalReminder`) |
| `/src/server/reverseGeocodeRoute.ts` | Express `GET /api/reverse-geocode` handler querying OpenStreetMap Nominatim with strict coordinate validation, custom User-Agent, and 4s timeout |
| `/src/utils/watermarkCanvas.ts` | Dual-resolution HTML5 canvas processor generating sharp un-watermarked `forensicImage` (1280px / 0.92 JPEG) for Gemini spoof audit and watermarked `watermarkedThumbnail` (800px / 0.7 JPEG) for preview, download, and `localStorage` |
| `/src/utils/sampleSeedTicket.ts` | Pre-loaded realistic Dighi Ward (PCMC) Tier 1 sample ticket factory (`createInitialSeedTickets`) with full Pune/PCMC Marathi fields (`titleMr`, `summaryMr`, `addressMr`, `escalationNoteMr`, etc.) + SVG watermarked thumbnail |
| `/src/utils/clusterDetection.ts` | Active-only duplicate locality cluster detector (`>= 2` unresolved tickets) and pure SLA deadline / breach context helpers |
| `/src/utils/accountabilityMetrics.ts` | Pure KPI calculator for Resolution Score, avg resolution duration, active Tier 0–3 counts, and Ward Hotspot Alerts |
| `/src/utils/escalationCardCanvas.ts` | Pure HTML5 `<canvas>` `1080×1350` PNG generator for Tier 2/3 Escalation Notice Cards with Devanagari font loading, word wrapping, and safe photo embedding |
| `/src/utils/complaintStorage.ts` | `localStorage` load/save helpers, first-load seed initialization, safe startup `*Mr` translation merge preserving user progress (`mergeSeededTicketTranslations`), legacy ticket/tier migration, and ticket ID generator |
| `/src/services/complaintApi.ts` | Client `fetch` wrapper handling verified routing & spoof rejection payloads |
| `/src/services/escalationApi.ts` | Client `fetch` wrapper for `POST /api/generate-escalation` with typed error handling |
| `/src/services/reverseGeocodeApi.ts` | Client `fetch` wrapper for optional street/sub-area enrichment via `GET /api/reverse-geocode` |
| `/src/hooks/useGeolocation.ts` | GPS-first geolocation hook (`maximumAge: 0`) with Haversine ward matching and non-blocking street enrichment |
| `/src/hooks/useLiveCamera.ts` | Strictly on-demand rear-camera / desktop-webcam `getUserMedia` hook with clean track shutdown |
| `/src/hooks/useVoiceInput.ts` | Multilingual `SpeechRecognition` (`continuous: false`) hook |
| `/src/hooks/useSlaCountdown.ts` | Live 1-second persisted-deadline SLA countdown hook that freezes on `awaiting_checkin` / `resolved` and triggers check-in at `0` |
| `/src/i18n/translations.ts` | Complete English & Pune/PCMC civic Marathi UI dictionary, Devanagari numeral converter (`toDevanagariDigits`), Marathi countdown (`२दि ०३ ता ४८मि ०४ से`) & SLA tag (`(७२तास मुदत)`) formatters, and full department/portal/official localizers |
| `/src/context/LanguageContext.tsx` | React Context (`LanguageProvider` & `useLanguage`) persisting active `en` / `mr` UI language in `localStorage` (`nagarsetu_lang`) |
| `/src/components/AppHeader.tsx` | Sticky top bar with brand wordmark, desktop tab navigation, global `English / मराठी` dropdown switcher, and active ticket badge |
| `/src/components/MobileTabBar.tsx` | Fixed bottom thumb-zone tab navigation for mobile viewports |
| `/src/components/AppFooter.tsx` | Footer housing the discrete `Judge Demo Mode (Sample Upload)` switch |
| `/src/components/LiveCapturePanel.tsx` | On-demand live camera card, compressed preview, download/retake, and gated demo upload |
| `/src/components/LocationSelector.tsx` | GPS-first automatic ward lock card (`GPS LOCKED`), manual 6-locality fallback (`MANUAL LOCALITY`), and photo watermark sync prompt |
| `/src/components/MultilingualInputPanel.tsx` | Complaint description textarea, Marathi/Hindi/English selector, and mic button |
| `/src/components/WaitConfirmationGate.tsx` | Mandatory 24-hour confirmation checkbox, emergency helper note, and calm patience notice card |
| `/src/components/TierLadderCard.tsx` | Shared active-tier-only action card (MSEDCL Tier 0/1, PCMC Tier 1, PMC Tier 1, Tier 2/3) with collapsed passed history and locked future roadmap preview |
| `/src/components/BilingualDraftCard.tsx` | English/Marathi formal drafts with toggle, Side-by-Side view, and Copy Official Text toast |
| `/src/components/RoutingResultCard.tsx` | Spoof Guard rejection card, verified badge + auto-save banner, locked-tier action card, drafts, and error fallback |
| `/src/components/ReportIssueView.tsx` | Complete 'Report Issue' tab intake flow, 24-hour gate, and full-width routing result workspace |
| `/src/components/TierProgressBar.tsx` | Dynamic 4-step (MSEDCL) / 3-step (Municipal) progress bar distinguishing Passed, Active, Check-In Due, Locked, and Resolved states |
| `/src/components/EarlyResolutionBox.tsx` | Prominent green `Mark as Resolved` button with lightweight inline confirmation box and optional resolution note |
| `/src/components/DeadlineCheckInCard.tsx` | Interactive `Resolved vs. Escalate` deadline check-in card and Tier 3 final `Public / MLA Reminder` prompt |
| `/src/components/EscalationCardPreviewModal.tsx` | Accessible preview modal rendering the `1080×1350` PNG card with `Download PNG` (`nagarsetu-escalation-<ticketId>.png`) and `Close` buttons |
| `/src/components/EscalationNoticePanel.tsx` | Formal bilingual Escalation Notice / Tier 3 Reminder card with Email, Share Accountability Alert, Copy Notice, and Tier 2/3 PNG card preview trigger |
| `/src/components/AccountabilitySummaryStrip.tsx` | Top 3-card Civic Accountability Summary Strip (Resolution Score, Active Tier 0–3 Breakdown, Ward Hotspot Alert) |
| `/src/components/ComplaintListItem.tsx` | Accountability ticket card with watermarked thumbnail, cluster badge, live countdown, early resolution, deadline simulation/check-in, and locked tiers |
| `/src/components/SlaTrackerView.tsx` | 'SLA Escalation Tracker' accountability dashboard with Summary Strip, `Active | Resolved | All` filter switcher, active-only Duplicate Cluster banner, and authority filters |
| `/src/App.tsx` | Root shell wrapped in `LanguageProvider` managing tab navigation, persisted lifecycle/escalation/resolution state, and Judge Demo Mode |
