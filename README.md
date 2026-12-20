# Bhasha-Setu 2.0 (भाषा-सेतू) — Real-Time Vernacular Paperwork Guardian

**Gemini 4 Sprints • AI for India**  
A production-grade, mobile-first Next.js 15 PWA that turns any smartphone or web browser into a proactive **Marathi, Hindi, and Hinglish** paperwork guardian & visual co-pilot — powered 100% by the Google Gemini `v1beta` & Google Cloud ecosystem.

- **Live Deployment (Cloud Run • Mumbai `asia-south1`):** https://bhasha-setu-1005654513493.asia-south1.run.app
- **Engineering Blueprint:** [Bhasha-Setu-2.0-Antigravity-Blueprint.pdf](./Bhasha-Setu-2.0-Antigravity-Blueprint.pdf)
- **Active Production App:** [`bhasha-setu-scratch/`](./bhasha-setu-scratch/)

---

## The Problem
Over **500 million Indian citizens** encounter formal English physical paperwork—personal loan agreements, government welfare schemes (Ladki Bahin Yojana, PM-Kisan), bank Re-KYC forms, and legal notices. This comprehension gap leads to:
- Signing predatory clauses (**36% penal interest**, pre-checked **ECS/NACH auto-debit**, mandatory bundled insurance, blank security cheques).
- Paying **₹200–₹1,000** to unauthorized middlemen for **₹0–₹30** official government services.
- Rejected welfare/banking applications due to formatting rules (signature outside box, initials instead of passbook name, missing revenue stamps).

## The Solution
Point your camera at any paper form (or launch 3 built-in Indian Demo Forms) and **speak naturally in Marathi, Hindi, or Hinglish — zero typing required**:
1. **Real-Time Voice + Vision Co-Pilot:** Native WebRTC audio with hardware Acoustic Echo Cancellation (AEC), continuous 1 FPS visual observation, and instant mid-sentence barge-in.
2. **Calibrated 11-Point Trap & Scam Shield (`0` Output Tokens):** Scores 9 atomic trap checks + document type + overall danger level in one sub-second pass and verbally warns the citizen before signing.
3. **"Ghost-Fill" Visual Copy Guide:** Overlays royal-blue **BLOCK LETTERS** inside exact blank boxes, red hazard alerts over trap clauses, and green signature targets—complete with an interactive Before/After drag slider, fullscreen zoom, and print support.
4. **Anti-Middleman Grounding & Offline Family Handoff:** Verifies official `.gov.in` fees and nearest Maha e-Seva Kendras / bank branches on Google Maps, caches an offline Marathi/Hindi WAV audio brief for zero-signal bank basements, and generates a 1-tap **Zero-PII WhatsApp Family Share** summary.

---

## 5-Model Google Gemini `v1beta` Architecture

| Capability | Google Model / API (`v1beta`) | Role in Bhasha-Setu 2.0 |
|---|---|---|
| **Live Voice & Camera Co-Pilot** | `gemini-live-1` (Live Interactions API, WebRTC + Ephemeral Tokens) | Direct browser-to-Gemini WebRTC audio (hardware AEC), 1 FPS JPEG DataChannel (`<48 KiB`), Marathi/Hindi/Hinglish speech, natural barge-in, and async tool calling (`google_search`, `find_submission_center`, `generate_form_checklist`) |
| **Calibrated Trap & Scam Shield** | `gemini-decision-2` (Decisions API • **0 output tokens**) | Evaluates 9 `noul` trap checks + 1 `choice` (doc type) + 1 `score` (0–3 danger rubric) in one forward pass (`~175ms`) |
| **Ghost-Fill Visual Copy Guide** | `gemini-nano-banana-3` (Paid Tier) + Spatial Canvas Fallback | Produces annotated visual overlays (blue-pen BLOCK LETTERS, red trap boxes, green signature circles) with zero-failure spatial compositing fallback |
| **Anti-Middleman Rules & Centers** | `gemini-helium` + `google_search` + `google_maps` Grounding + Places API (New) | Verifies official government fees, deadlines, `.gov.in` citations, and top 3 nearest verified submission centers with live open/closed status |
| **Offline Vernacular Audio Brief** | `gemini-3.8-flash-lite-tts` | Generates a warm Marathi/Hindi/Hinglish RIFF `audio/wav` brief cached locally in the PWA for airplane-mode playback inside bank halls |
| **Privacy, Data & Hosting** | Cloud Run (`asia-south1`) + Cloud Firestore + On-Device DPDP PII Guard | Mumbai India data residency, short-lived interaction-scoped `auth_tokens`, `store: false` ephemeral Live sessions, and deterministic Aadhaar/PAN/Card/CVV/OTP redaction (while preserving 6-digit Indian Postal PIN codes) |

---

## Repository Structure

```text
.
├── Dockerfile                              # Root multi-stage Node 22 standalone container for Cloud Run (PORT=8080)
├── Bhasha-Setu-2.0-Antigravity-Blueprint.pdf
└── bhasha-setu-scratch/                    # Production Next.js 15 App Router PWA
    ├── Dockerfile                          # Subfolder Cloud Run Dockerfile
    ├── next.config.ts                      # output: "standalone", images: { unoptimized: true }
    ├── public/
    │   ├── manifest.json                   # Installable PWA manifest
    │   ├── sw.js                           # Offline Service Worker cache
    │   └── icon.svg                        # Brand icon
    ├── scripts/
    │   ├── smoke-test.mjs                  # 5-model v1beta API smoke test
    │   ├── test-phase4.mjs                 # Automated API route & PII tests
    │   ├── test-phase5.mjs                 # Automated UI component tests
    │   └── test-phase6.mjs                 # Automated screen, canvas & prompt tests
    └── src/
        ├── app/
        │   ├── page.tsx                    # Screen 1: Language Picker, Judge Demo & Saved Offline Checklists
        │   ├── scan/page.tsx               # Screen 2: Live Camera/Demo Canvas, WebRTC HUD & Trap Shield
        │   ├── checklist/[id]/page.tsx     # Screen 3: Before/After Ghost-Fill Slider, Copy Fields, Maps & Audio
        │   └── api/
        │       ├── live/session/route.ts   # Mints gemini-live-1 ephemeral auth_token
        │       ├── audit/route.ts          # gemini-decision-2 11-point Trap Shield
        │       ├── ghost-fill/route.ts     # gemini-nano-banana-3 + spatial fallback
        │       ├── verify/route.ts         # gemini-helium Search + Maps + Places API
        │       ├── checklist/route.ts      # gemini-helium structured checklist extractor
        │       └── audio-brief/route.ts    # gemini-3.8-flash-lite-tts offline WAV brief
        ├── components/                     # RiskShieldBanner, LiveCaptionsBar, GhostFillViewer, SubmissionCenterCard, OfflineAudioPlayer, ServiceWorkerRegistrar
        └── lib/                            # genaiServer, liveWebRTCClient, systemPrompts, piiGuard, apiHelpers, firebase, demoForms, types
```

---

## Privacy, DPDP Compliance & Unit Economics
- **Zero API Key Exposure:** `GEMINI_API_KEY` and `GOOGLE_MAPS_API_KEY` stay strictly on the server; browsers only receive 30-minute interaction-scoped `auth_tokens`.
- **Zero-PII Storage:** Live sessions enforce `store: false`. `piiGuard.ts` deterministically masks 12-digit Aadhaar numbers, PANs, 16-digit bank cards, and CVV/OTP/4-digit PINs across transcripts, checklists, Ghost-Fill prompts, TTS scripts, and WhatsApp shares—while keeping 6-digit Indian Postal PIN codes intact.
- **Unit Economics:** ~**₹3.50 per complete walkthrough** (a **99% cost reduction** compared to ₹200–₹1,000 middleman charges), hosted in Mumbai (`asia-south1`).

---

## Local Quick Start

```powershell
# 1. Navigate to the production app folder
cd bhasha-setu-scratch

# 2. Install dependencies
npm install

# 3. Configure environment variables (never commit .env.local!)
# Add GEMINI_API_KEY=<your_google_ai_studio_key> in .env.local

# 4. Run automated unit, route, and component tests (18/18 suites)
npm test

# 5. Optional: Run live 5-model v1beta API smoke test
node scripts/smoke-test.mjs

# 6. Start local development server (http://localhost:3000)
npm run dev
```

---

## Deploy to Google Cloud Run (`asia-south1` Mumbai)

```bash
gcloud run deploy bhasha-setu \
  --source . \
  --region asia-south1 \
  --allow-unauthenticated \
  --min-instances=1 \
  --set-env-vars="GEMINI_API_KEY=YOUR_PAID_GEMINI_API_KEY"
```

---

*Disclaimer: Bhasha-Setu provides informational vernacular guidance to help citizens understand physical paperwork and does not replace official legal, banking, or financial advice. Always verify final terms before signing.*
