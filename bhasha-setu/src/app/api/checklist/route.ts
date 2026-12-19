import { NextResponse } from "next/server";
import { getGenAIClient } from "@/lib/genaiServer";
import type { ChecklistField, LanguageCode } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const LANG_LABEL: Record<LanguageCode, string> = {
  mr: "natural everyday Marathi (Devanagari script)",
  hi: "natural everyday Hindi (Devanagari script)",
  en: "simple Indian English / Hinglish",
};

function parseJsonResponse(text: string): Record<string, unknown> | null {
  try {
    const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
    const raw = fenced ? fenced[1].trim() : text.trim();
    const s = raw.indexOf("{");
    const e = raw.lastIndexOf("}");
    if (s === -1 || e === -1) return null;
    return JSON.parse(raw.slice(s, e + 1));
  } catch {
    return null;
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      imageBase64?: string;
      mimeType?: string;
      language?: LanguageCode;
      transcriptText?: string;
      defaultUserValues?: Record<string, string>;
    };

    const lang: LanguageCode =
      body.language === "mr" || body.language === "hi" || body.language === "en"
        ? body.language
        : "mr";

    const ai = getGenAIClient();

    const inputParts: Array<Record<string, unknown>> = [];
    if (body.imageBase64) {
      const cleanBase64 = body.imageBase64.includes(",")
        ? body.imageBase64.split(",")[1]
        : body.imageBase64;
      inputParts.push({
        type: "image",
        data: cleanBase64,
        mime_type: body.mimeType || "image/jpeg",
      });
    }

    const hintContext = body.defaultUserValues
      ? `\nKnown user profile/demo details (never invent Aadhaar/PIN/CVV): ${JSON.stringify(body.defaultUserValues)}`
      : "";
    const convoContext = body.transcriptText
      ? `\nLive voice walkthrough transcript so far:\n${body.transcriptText.slice(0, 3000)}`
      : "";

    inputParts.push({
      type: "text",
      text: `You are Bhasha-Setu, an expert Indian vernacular paperwork assistant.
Analyze the physical document image and transcript, and generate an actionable form-filling checklist in ${LANG_LABEL[lang]}.
NEVER include full 12-digit Aadhaar numbers, bank PINs, or CVVs.
${hintContext}${convoContext}

Return ONLY valid JSON with this exact schema:
{
  "documentTitle": "Short clear document title",
  "centerType": "Best physical submission center (e.g. Maha e-Seva Kendra, Bank Branch, Post Office)",
  "plainSummary": "2 short clear sentences explaining what this document is and key takeaway in ${LANG_LABEL[lang]}",
  "riskAlerts": ["Clear bullet warning for every hidden fee, auto-debit box, bundled insurance, signature rule, or revenue stamp in ${LANG_LABEL[lang]}"],
  "fields": [
    {
      "label": "Field Name as printed on form (e.g. 1. APPLICANT FULL NAME)",
      "suggestedValue": "Exact CAPITAL-LETTER value to copy onto paper (from user transcript or sample placeholder)",
      "guidance": "Short friendly instruction in ${LANG_LABEL[lang]}",
      "warning": "Optional strict formatting warning (e.g. No initials / Sign inside box)"
    }
  ],
  "requiredDocuments": ["List of mandatory supporting documents to carry in ${LANG_LABEL[lang]}"]
}`,
    });

    const interaction = await ai.interactions.create({
      model: "gemini-helium",
      input: inputParts as never,
    } as never);

    const parsed = parseJsonResponse(interaction.output_text || "");
    if (!parsed) {
      throw new Error("Could not parse structured checklist from document");
    }

    const fields: ChecklistField[] = Array.isArray(parsed.fields)
      ? parsed.fields.map((f: Record<string, unknown>) => ({
          label: String(f.label ?? "Field"),
          suggestedValue: String(f.suggestedValue ?? f.suggested_value ?? ""),
          guidance: String(f.guidance ?? ""),
          warning: f.warning ? String(f.warning) : undefined,
        }))
      : [];

    return NextResponse.json({
      documentTitle: String(parsed.documentTitle || "Physical Paper Form"),
      centerType: String(parsed.centerType || "Maha e-Seva Kendra"),
      plainSummary: String(parsed.plainSummary || ""),
      riskAlerts: Array.isArray(parsed.riskAlerts) ? parsed.riskAlerts.map(String) : [],
      fields,
      requiredDocuments: Array.isArray(parsed.requiredDocuments)
        ? parsed.requiredDocuments.map(String)
        : ["Aadhaar Card Copy", "Passport Photograph"],
    });
  } catch (err) {
    console.error("[/api/checklist] Error:", err);
    const message = err instanceof Error ? err.message : "Failed to extract form checklist";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
