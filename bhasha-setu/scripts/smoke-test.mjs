#!/usr/bin/env node
/**
 * Bhasha-Setu 2.0 — Phase 1 Multi-Model API Smoke Test
 * Run: node scripts/smoke-test.mjs
 * Verifies all 5 Google Gemini API models on v1beta before live demo.
 */
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { GoogleGenAI } from "@google/genai";

// Load .env.local manually so no extra dotenv dependency is needed
const envPath = resolve(process.cwd(), ".env.local");
if (existsSync(envPath)) {
  for (const line of readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
    if (key && !(key in process.env)) process.env[key] = val;
  }
}

const apiKey = process.env.GEMINI_API_KEY;
if (!apiKey || apiKey === "your_paid_gemini_api_key_here") {
  console.error("❌ GEMINI_API_KEY is missing in .env.local!");
  console.error("   Copy .env.local.example -> .env.local and paste your Google AI Studio Paid key.");
  process.exit(1);
}

const ai = new GoogleGenAI({
  apiKey,
  httpOptions: { apiVersion: "v1beta" },
});

async function runCheck(name, fn) {
  const start = Date.now();
  try {
    const detail = await fn();
    console.log(`✅ [PASS] ${name} (${Date.now() - start}ms) — ${detail}`);
    return true;
  } catch (err) {
    console.error(`❌ [FAIL] ${name} (${Date.now() - start}ms) — ${err?.message || err}`);
    return false;
  }
}

console.log("\n🚀 Bhasha-Setu 2.0 — Running 5-Model Google AI Smoke Test (v1beta)...\n");

const results = [];

// 1. Live Interactions API + Ephemeral Token (gemini-live-1)
results.push(
  await runCheck("1. gemini-live-1 (Live Session + Ephemeral Token)", async () => {
    const interaction = await ai.interactions.create({
      model: "gemini-live-1",
      store: false,
      system_instruction: "You are Bhasha-Setu, a helpful Marathi and Hindi paperwork assistant.",
      generation_config: {
        thinking_level: "low",
        speech_config: [{ voice: "Kore", language: "mr-IN" }],
      },
      api_version: "v1beta",
    });
    const token = await ai.interactions.authTokens.create(interaction.id, {
      api_version: "v1beta",
    });
    return `id=${interaction.id.slice(0, 12)}..., token=${token.auth_token.slice(0, 20)}...`;
  }),
);

// 2. Calibrated Decisions API (gemini-decision-2)
results.push(
  await runCheck("2. gemini-decision-2 (Trap & Scam Shield • 0 Output Tokens)", async () => {
    const res = await ai.decisions.create({
      model: "gemini-decision-2",
      input:
        "LOAN AGREEMENT CLAUSE 14: Borrower agrees to automatic ECS bank debit and 36% per annum penal late fee plus mandatory bundled insurance.",
      questions: {
        has_predatory_clause: {
          type: "noul",
          instructions: "Does this text contain a high penalty fee, auto-debit mandate, or bundled insurance?",
        },
      },
    });
    const ans = res.answers?.has_predatory_clause;
    const prob = ans?.type === "noul" ? ans.noul : "n/a";
    return `P(predatory)=${Number(prob).toFixed(2)}, output_tokens=${res.usage?.total_output_tokens ?? 0}`;
  }),
);

// 3. Gemini Helium + Google Search Grounding
results.push(
  await runCheck("3. gemini-helium (Live Google Search Grounding)", async () => {
    const res = await ai.interactions.create({
      model: "gemini-helium",
      input: "What is the official website URL for Maharashtra Ladki Bahin Yojana or PM-Kisan?",
      tools: [{ type: "google_search" }],
    });
    const preview = (res.output_text || "").replace(/\s+/g, " ").slice(0, 75);
    return `"${preview}..."`;
  }),
);

// 4. Nano Banana 3 (Paid Tier — Ghost-Fill Visual Engine)
results.push(
  await runCheck("4. gemini-nano-banana-3 (Paid Tier Ghost-Fill Image Engine)", async () => {
    const res = await ai.interactions.create({
      model: "gemini-nano-banana-3",
      input: "A minimal white paper bank form box labeled NAME with blue handwritten text RAMESH PATIL inside.",
      response_format: {
        type: "image",
        image_size: "1K",
      },
    });
    const bytes = res.output_image?.data ? Buffer.from(res.output_image.data, "base64").length : 0;
    if (!bytes) throw new Error("No output_image returned");
    return `generated ${(bytes / 1024).toFixed(1)} KB image`;
  }),
);

// 5. Gemini 3.8 Flash-Lite TTS (Offline Marathi/Hindi Audio Brief)
results.push(
  await runCheck("5. gemini-3.8-flash-lite-tts (Marathi Offline Audio Brief)", async () => {
    const res = await ai.interactions.create({
      model: "gemini-3.8-flash-lite-tts",
      input: [
        {
          type: "user_input",
          content: [
            {
              type: "text",
              text: "नमस्कार! भाषा-सेतू तयार आहे. तुमचा फॉर्म सुरक्षितपणे तपासला गेला आहे.",
              annotations: [
                { type: "speech_metadata", style: "warm, patient, clear Indian voice" },
              ],
            },
          ],
        },
      ],
      response_format: { type: "audio" },
      generation_config: {
        speech_config: [{ voice: "Kore" }],
      },
    });
    const bytes = res.output_audio?.data ? Buffer.from(res.output_audio.data, "base64").length : 0;
    if (!bytes) throw new Error("No output_audio returned");
    return `generated ${(bytes / 1024).toFixed(1)} KB WAV audio`;
  }),
);

const passed = results.filter(Boolean).length;
console.log(`\n📊 Result: ${passed}/${results.length} models passed.\n`);
process.exit(passed === results.length ? 0 : 1);
