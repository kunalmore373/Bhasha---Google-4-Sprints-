import test from "node:test";
import assert from "node:assert/strict";

import {
  extractJsonObject,
  normalizeCoordinates,
  normalizeLanguage,
  parseBase64Image,
  stripTrailingSentencePunctuation,
} from "../src/lib/apiHelpers.ts";
import { scanAndMaskPii, sanitizeChecklistForStorage } from "../src/lib/piiGuard.ts";
import { setGenAIClientForTesting } from "../src/lib/genaiServer.ts";

import { POST as auditPost } from "../src/app/api/audit/route.ts";
import { POST as verifyPost } from "../src/app/api/verify/route.ts";
import { POST as checklistPost } from "../src/app/api/checklist/route.ts";
import { POST as ghostFillPost } from "../src/app/api/ghost-fill/route.ts";
import { POST as audioBriefPost } from "../src/app/api/audio-brief/route.ts";
import { POST as liveSessionPost } from "../src/app/api/live/session/route.ts";

const SAMPLE_PNG_DATA_URL = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";

function jsonReq(url, body) {
  return new Request(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

test("apiHelpers: extractJsonObject handles code fences and trailing braces in prose", () => {
  const messy = `Here is the verified output:\n{"schemeOrDocName":"Ladki Bahin","officialFee":"₹0 {Free}"}\nNote: {do not pay agents}`;
  const parsed = extractJsonObject(messy);
  assert.deepEqual(parsed, {
    schemeOrDocName: "Ladki Bahin",
    officialFee: "₹0 {Free}",
  });

  const fenced = "```json\n{\"a\": 1, \"nested\": {\"b\": \"x\"}}\n```\nExtra {brace}";
  assert.deepEqual(extractJsonObject(fenced), { a: 1, nested: { b: "x" } });
  assert.equal(extractJsonObject("[]"), null);
  assert.equal(extractJsonObject("no json here"), null);
});

test("apiHelpers: parseBase64Image detects MIME from data URL and rejects empty/corrupt data", () => {
  const parsed = parseBase64Image(SAMPLE_PNG_DATA_URL);
  assert.ok(parsed);
  assert.equal(parsed.mimeType, "image/png");
  assert.ok(parsed.data.startsWith("iVBORw0KGgo"));

  // Explicit jpeg passed by caller should not override real PNG header in data URL
  const parsedOverride = parseBase64Image(SAMPLE_PNG_DATA_URL, "image/jpeg");
  assert.equal(parsedOverride?.mimeType, "image/png");

  // Empty data URL must fail validation instead of sending empty bytes to Gemini
  assert.equal(parseBase64Image("data:image/jpeg;base64,"), null);
  assert.equal(parseBase64Image("   "), null);
  assert.equal(parseBase64Image("not valid base64 $$$"), null);
});

test("apiHelpers: normalizeCoordinates and normalizeLanguage validate inputs safely", () => {
  assert.deepEqual(normalizeCoordinates(19.076, 72.8777), { lat: 19.076, lng: 72.8777 });
  assert.deepEqual(normalizeCoordinates("18.52", "73.85"), { lat: 18.52, lng: 73.85 });
  assert.deepEqual(normalizeCoordinates(999, 73.85), { lat: 18.5204, lng: 73.8567 });
  assert.deepEqual(normalizeCoordinates(NaN, undefined), { lat: 18.5204, lng: 73.8567 });
  assert.equal(normalizeLanguage("hi"), "hi");
  assert.equal(normalizeLanguage("invalid"), "mr");
  assert.equal(stripTrailingSentencePunctuation("शुल्क ₹0 आहे।."), "शुल्क ₹0 आहे");
});

test("piiGuard: masks Aadhaar, PAN, Bank Card, and secret PIN/CVV/OTP while preserving Indian Postal PIN codes & data URLs", () => {
  const sample =
    "Aadhaar 1234 5678 9012, PAN abcde1234f, Card 4111-2222-3333-4444, OTP: 982341, UPI PIN: 654321, PIN: 1234, Address: Baramati PIN: 413102, PIN Code 411001";
  const res = scanAndMaskPii(sample);
  assert.equal(res.hasPii, true);
  assert.equal(res.redactionCount, 6);
  assert.ok(!res.redactedText.includes("1234 5678 9012"));
  assert.ok(res.redactedText.includes("XXXX-XXXX-9012"));
  assert.ok(res.redactedText.includes("ABXXX4F"));
  assert.ok(res.redactedText.includes("XXXX-XXXX-XXXX-4444"));
  assert.ok(!res.redactedText.includes("982341"));
  assert.ok(!res.redactedText.includes("654321"));
  // Indian 6-digit Postal PIN codes must NOT be redacted!
  assert.ok(res.redactedText.includes("PIN: 413102"));
  assert.ok(res.redactedText.includes("PIN Code 411001"));

  const { sanitized, redactions } = sanitizeChecklistForStorage({
    img: SAMPLE_PNG_DATA_URL,
    note: "My Aadhaar is 9999-8888-7777 and Village PIN: 413102",
  });
  assert.equal(sanitized.img, SAMPLE_PNG_DATA_URL);
  assert.equal(sanitized.note, "My Aadhaar is XXXX-XXXX-7777 and Village PIN: 413102");
  assert.equal(redactions, 1);
});

test("POST /api/audit: validates bad payloads and promotes dangerLevel when critical traps fire", async () => {
  // 1. Malformed JSON -> 400
  const badJsonRes = await auditPost(jsonReq("http://localhost/api/audit", "{broken"));
  assert.equal(badJsonRes.status, 400);

  // 2. Empty data URL -> 400
  const emptyImgRes = await auditPost(
    jsonReq("http://localhost/api/audit", { imageBase64: "data:image/jpeg;base64," }),
  );
  assert.equal(emptyImgRes.status, 400);

  // 3. Calibrated decision response where score is low (0.4) but critical trap noul fires (0.91)
  let capturedDecisionReq = null;
  setGenAIClientForTesting({
    decisions: {
      create: async (req) => {
        capturedDecisionReq = req;
        return {
          answers: {
            document_type: { type: "choice", choice: "bank_loan_agreement", confidence: 0.94 },
            overall_danger_level: { type: "score", score: 0.4, confidence: 0.85 },
            has_hidden_auto_debit: { type: "noul", noul: 0.91, confidence: 0.91 },
            has_predatory_interest: { type: "noul", noul: 0.87, confidence: 0.87 },
            has_signature_or_thumbprint: { type: "noul", noul: 0.72, confidence: 0.72 },
          },
          usage: { total_output_tokens: 0 },
        };
      },
    },
  });

  try {
    const okRes = await auditPost(
      jsonReq("http://localhost/api/audit", {
        imageBase64: SAMPLE_PNG_DATA_URL,
        language: "mr",
      }),
    );
    assert.equal(okRes.status, 200);
    const body = await okRes.json();

    assert.equal(Object.keys(capturedDecisionReq.questions).length, 11);
    assert.equal(capturedDecisionReq.input[0].mime_type, "image/png");
    assert.equal(body.documentType, "bank_loan_agreement");
    assert.equal(body.outputTokens, 0);
    // Monotonicity check: 2 critical signals must NOT report dangerLevel === "safe"!
    assert.equal(body.dangerLevel, "high_risk");
    assert.ok(body.dangerNormalized >= 67);
    assert.equal(body.signals.length, 3);
    assert.equal(body.signals[0].key, "has_hidden_auto_debit");
    assert.ok(body.urgentWarning?.startsWith("थांबा!"));
  } finally {
    setGenAIClientForTesting(null);
  }
});

test("POST /api/verify: extracts google_maps_result places, search citations, and handles empty body", async () => {
  setGenAIClientForTesting({
    interactions: {
      create: async (req) => {
        const hasMaps = req.tools?.some((t) => t.type === "google_maps");
        if (hasMaps) {
          // Simulate Maps Grounding returning google_maps_result step WITHOUT inline place_citation
          return {
            output_text: "Here are 2 nearby Maha e-Seva Kendras in Pune.",
            steps: [
              {
                type: "google_maps_result",
                call_id: "c1",
                result: [
                  {
                    places: [
                      {
                        name: "Shivajinagar Maha e-Seva Kendra",
                        url: "https://maps.google.com/?cid=111",
                      },
                      {
                        name: "Kothrud Citizen Setu",
                        url: "javascript:alert(1)", // unsafe URL must be sanitized to google maps search URL
                      },
                    ],
                  },
                ],
              },
            ],
          };
        }
        return {
          output_text:
            'Verified JSON:\n```json\n{"schemeOrDocName":"Majhi Ladki Bahin Yojana","officialFee":"₹0 मोफत","deadline":"सुरू आहे","eligibilitySummary":"महाराष्ट्र अधिवास आवश्यक.","antiMiddlemanTip":"पावती नक्की घ्या."}\n```\nNote {extra brace}',
          steps: [
            {
              type: "model_output",
              content: [
                {
                  type: "text",
                  annotations: [
                    {
                      type: "url_citation",
                      title: "Ladki Bahin Official Portal",
                      url: "https://ladakibahin.maharashtra.gov.in",
                    },
                  ],
                },
              ],
            },
          ],
        };
      },
    },
  });

  try {
    // Empty POST body should gracefully succeed with defaults instead of throwing SyntaxError 500
    const res = await verifyPost(new Request("http://localhost/api/verify", { method: "POST" }));
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.schemeOrDocName, "Majhi Ladki Bahin Yojana");
    assert.equal(data.citations.length, 1);
    assert.equal(data.citations[0].url, "https://ladakibahin.maharashtra.gov.in");
    assert.equal(data.centers.length, 2);
    assert.equal(data.centers[0].name, "Shivajinagar Maha e-Seva Kendra");
    assert.equal(data.centers[0].mapsUrl, "https://maps.google.com/?cid=111");
    assert.ok(data.centers[1].mapsUrl.startsWith("https://www.google.com/maps/search/"));
  } finally {
    setGenAIClientForTesting(null);
  }
});

test("POST /api/checklist: masks PII on both input and LLM output and survives null field items", async () => {
  let sentPromptText = "";
  setGenAIClientForTesting({
    interactions: {
      create: async (req) => {
        sentPromptText = req.input.find((p) => p.type === "text")?.text || "";
        return {
          output_text: JSON.stringify({
            documentTitle: "Bank KYC Form",
            centerType: "Bank Branch",
            plainSummary: "KYC update for Aadhaar 1234 5678 9012.",
            riskAlerts: ["Never share OTP: 445566 with anyone", null],
            fields: [
              null,
              {
                label: "1. AADHAAR NUMBER",
                suggested_value: "1234 5678 9012",
                guidance: "Copy from card",
              },
            ],
            requiredDocuments: ["PAN Card ABCDE1234F"],
          }),
        };
      },
    },
  });

  try {
    const res = await checklistPost(
      jsonReq("http://localhost/api/checklist", {
        imageBase64: SAMPLE_PNG_DATA_URL,
        language: "en",
        transcriptText: "User accidentally said Aadhaar 9876 5432 1098 and PIN: 1234",
      }),
    );
    assert.equal(res.status, 200);
    const data = await res.json();

    // Prompt sent to Gemini must already have Aadhaar/PIN redacted
    assert.ok(!sentPromptText.includes("9876 5432 1098"));
    assert.ok(sentPromptText.includes("XXXX-XXXX-1098"));

    // Returned JSON must also redact any PII produced by the model
    assert.ok(!JSON.stringify(data).includes("1234 5678 9012"));
    assert.ok(!JSON.stringify(data).includes("ABCDE1234F"));
    assert.equal(data.fields.length, 1);
    assert.equal(data.fields[0].suggestedValue, "XXXX-XXXX-9012");
  } finally {
    setGenAIClientForTesting(null);
  }
});

test("POST /api/ghost-fill: redacts PII before prompt construction and returns PNG data URL", async () => {
  let capturedPrompt = "";
  setGenAIClientForTesting({
    interactions: {
      create: async (req) => {
        capturedPrompt = req.input.find((p) => p.type === "text")?.text || "";
        return {
          output_image: {
            data: "iVBORw0KGgoAAAANSUhEUg==",
            mime_type: "image/png",
          },
        };
      },
    },
  });

  try {
    const res = await ghostFillPost(
      jsonReq("http://localhost/api/ghost-fill", {
        imageBase64: SAMPLE_PNG_DATA_URL,
        fields: [{ label: "ID", suggestedValue: "1234 5678 9012", guidance: "Write neatly" }],
        riskAlerts: ["Check clause 14"],
      }),
    );
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.ok(!capturedPrompt.includes("1234 5678 9012"));
    assert.ok(capturedPrompt.includes("XXXX-XXXX-9012"));
    assert.equal(data.ghostFillImageDataUrl, "data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==");
  } finally {
    setGenAIClientForTesting(null);
  }
});

test("POST /api/audio-brief & /api/live/session: avoid double punctuation, mask PII, and mint live token", async () => {
  setGenAIClientForTesting({
    interactions: {
      create: async (req) => {
        if (req.model === "gemini-live-1") {
          return { id: "inter_live_123456" };
        }
        return {
          output_audio: {
            data: "UklGRiQAAABXQVZFZm10IBAAAAABAAEA",
            mime_type: "audio/wav",
          },
        };
      },
      authTokens: {
        create: async () => ({
          auth_token: "auth_tokens/ephem_secret_xyz",
          expires_at: "2026-12-19T14:00:00.000Z",
        }),
      },
    },
  });

  try {
    const ttsRes = await audioBriefPost(
      jsonReq("http://localhost/api/audio-brief", {
        documentTitle: "Ladki Bahin.",
        plainSummary: "अर्ज मोफत आहे.",
        riskAlerts: ["आधार 1234 5678 9012 कोणालाही सांगू नका."],
        requiredDocuments: ["आधार कार्ड."],
        nearestCenterName: "पुणे सेतू केंद्र.",
        language: "mr",
      }),
    );
    assert.equal(ttsRes.status, 200);
    const ttsData = await ttsRes.json();
    assert.ok(!ttsData.script.includes(".."));
    assert.ok(!ttsData.script.includes("1234 5678 9012"));
    assert.ok(ttsData.audioBriefDataUrl.startsWith("data:audio/wav;base64,"));

    const liveRes = await liveSessionPost(
      jsonReq("http://localhost/api/live/session", { language: "hi" }),
    );
    assert.equal(liveRes.status, 200);
    const liveData = await liveRes.json();
    assert.equal(liveData.interactionId, "inter_live_123456");
    assert.equal(liveData.authToken, "auth_tokens/ephem_secret_xyz");
    assert.equal(liveData.language, "hi");
  } finally {
    setGenAIClientForTesting(null);
  }
});
