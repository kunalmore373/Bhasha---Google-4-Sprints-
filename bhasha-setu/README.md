# Bhasha-Setu 2.0 — Real-Time Vernacular Paperwork Guardian

**Gemini 4 Sprints • AI for India**  
A production-grade, mobile-first Next.js PWA that turns any smartphone camera into a proactive Marathi, Hindi, and Hinglish paperwork co-pilot — powered 100% by the Google AI & Google Cloud ecosystem.

## Multi-Model Google AI Architecture

| Capability | Google Model / API | Role |
|---|---|---|
| **Live Voice & Camera Co-Pilot** | `gemini-live-1` (`v1beta`, WebRTC + Ephemeral Tokens) | Real-time Marathi/Hindi/Hinglish voice walkthrough with hardware echo cancellation, 1 FPS video, natural barge-in, and async tool calling |
| **Calibrated Trap & Scam Shield** | `gemini-decision-2` (`v1beta`, Decisions API • **0 output tokens**) | Evaluates 11 financial/legal trap checks in one pass (hidden ECS auto-debit, 36% penal interest, bundled insurance, blank cheques, revenue stamps) |
| **Ghost-Fill Visual Copy Guide** | `gemini-nano-banana-3` (`v1beta`, Paid Tier) | Generates an interactive before/after visual overlay of the citizen's exact physical form with blue-pen BLOCK LETTERS, red trap boxes, and green signature circles |
| **Anti-Middleman Rules & Centers** | `gemini-helium` + `google_search` + `google_maps` Grounding | Verifies official `.gov.in` fees/deadlines with citations and maps nearest Maha e-Seva Kendras, banks, and post offices |
| **Offline Audio Brief** | `gemini-3.8-flash-lite-tts` (`v1beta`) | Generates an offline-cached Marathi/Hindi WAV checklist playable without signal inside bank basements |
| **Data, Privacy & Hosting** | Cloud Run (`asia-south1`) + Cloud Firestore + On-Device PII Guard | Scale-to-zero HTTPS hosting in Mumbai with Zero-PII storage (Aadhaar/PAN/CVV masked before persistence or WhatsApp share) |

## Quick Start (Local Development)

```bash
# 1. Copy environment template and add your Paid Google AI Studio key
copy .env.local.example .env.local

# 2. Verify all 5 Gemini models on v1beta
node scripts/smoke-test.mjs

# 3. Start local server
npm run dev
```

## Deploy to Google Cloud Run (Zero Local CLI Needed)

1. Push this repository to GitHub (`git init && git add . && git commit -m "Bhasha-Setu 2.0 MVP" && git push`).
2. Open **Google Cloud Console → Cloud Run → Create Service → Continuously deploy from a repository (GitHub)**.
3. Select region **`asia-south1` (Mumbai)**, enable **Allow unauthenticated invocations**, and set `GEMINI_API_KEY` (plus optional `GOOGLE_MAPS_API_KEY` and `NEXT_PUBLIC_FIREBASE_*`) under **Variables & Secrets**.
4. During live judging, set **Minimum instances = `1`** for 0 ms cold start!
