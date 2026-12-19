# Bhasha-Setu 2.0 — Real-Time Vernacular Paperwork Guardian

**Gemini 4 Sprints • AI for India**  
A production-grade, mobile-first Next.js 15 PWA that turns any smartphone camera into a proactive **Marathi, Hindi, and Hinglish** paperwork guardian — powered 100% by the Google AI & Google Cloud ecosystem.

## Multi-Model Google AI Architecture

| Capability | Google Model / API (`v1beta`) | Role |
|---|---|---|
| **Live Voice & Camera Co-Pilot** | `gemini-live-1` (WebRTC + Ephemeral Tokens) | Real-time Marathi/Hindi/Hinglish voice walkthrough with hardware AEC, 1 FPS video, natural barge-in, and async tool calls |
| **Calibrated Trap & Scam Shield** | `gemini-decision-2` (Decisions API • **0 output tokens**) | Evaluates 11 financial/legal trap checks in one pass (hidden ECS auto-debit, 36% penal interest, bundled insurance, blank cheques, revenue stamps) |
| **Ghost-Fill Visual Copy Guide** | `gemini-nano-banana-3` (Paid Tier) | Interactive before/after visual overlay of the citizen's real physical form with blue-pen BLOCK LETTERS, red trap boxes, and green signature circles |
| **Anti-Middleman Rules & Centers** | `gemini-helium` + `google_search` + `google_maps` Grounding | Verifies official `.gov.in` fees/deadlines with citations and maps nearest Maha e-Seva Kendras, banks, and post offices |
| **Offline Audio Brief** | `gemini-3.8-flash-lite-tts` | Offline-cached Marathi/Hindi WAV checklist playable with zero signal inside bank basements |
| **Data, Privacy & Hosting** | Cloud Run (`asia-south1`) + Cloud Firestore + DPDP PII Guard | Scale-to-zero HTTPS hosting in Mumbai with Zero-PII storage (Aadhaar/PAN/CVV masked before persistence or WhatsApp share) |

## Quick Start

```powershell
# 1. Verify all 5 Gemini models on v1beta
node scripts/smoke-test.mjs

# 2. Start local development server
npm run dev
```

## Deploy to Google Cloud Run (`asia-south1` Mumbai)

1. Open **Google Cloud Console → Cloud Run → Create Service → Continuously deploy from a repository (GitHub)**.
2. Select **`kunalmore373/Bhasha---Google-4-Sprints-`**, build type **Dockerfile** (`bhasha-setu-scratch/Dockerfile`), region **`asia-south1` (Mumbai)**.
3. Allow unauthenticated invocations and add `GEMINI_API_KEY` under **Variables & Secrets**.
4. During judging, set **Minimum instances = `1`** for 0 ms cold start!
