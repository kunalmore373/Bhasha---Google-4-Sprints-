import { NextResponse } from "next/server";
import { getGenAIClient } from "@/lib/genaiServer";
import {
  extractJsonObject,
  normalizeLanguage,
  parseBase64Image,
  safeParseJsonBody,
} from "@/lib/apiHelpers";
import { sanitizeChecklistForStorage, scanAndMaskPii } from "@/lib/piiGuard";
import type { ChecklistField, LanguageCode } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const LANG_LABEL: Record<LanguageCode, string> = {
  mr: "natural everyday Marathi (Devanagari script)",
  hi: "natural everyday Hindi (Devanagari script)",
  en: "simple Indian English / Hinglish",
};

export async function POST(request: Request) {
  try {
    const parsedBody = await safeParseJsonBody<{
      imageBase64?: string;
      mimeType?: string;
      language?: LanguageCode;
      transcriptText?: string;
      defaultUserValues?: Record<string, string>;
    }>(request);

    if (!parsedBody.ok) {
      return NextResponse.json({ error: parsedBody.error }, { status: 400 });
    }

    const body = parsedBody.data;
    const lang = normalizeLanguage(body.language);

    const inputParts: Array<Record<string, unknown>> = [];
    if (body.imageBase64 !== undefined && body.imageBase64 !== null && body.imageBase64 !== "") {
      const parsedImage = parseBase64Image(body.imageBase64, body.mimeType);
      if (!parsedImage) {
        return NextResponse.json({ error: "Invalid imageBase64 payload" }, { status: 400 });
      }
      inputParts.push({
        type: "image",
        data: parsedImage.data,
        mime_type: parsedImage.mimeType,
      });
    }

    const ai = getGenAIClient();

    const safeDefaultValues =
      body.defaultUserValues && typeof body.defaultUserValues === "object" && !Array.isArray(body.defaultUserValues)
        ? sanitizeChecklistForStorage(body.defaultUserValues).sanitized
        : null;

    const hintContext = safeDefaultValues
      ? `\nKnown user profile/demo details (never invent Aadhaar/PIN/CVV): ${JSON.stringify(safeDefaultValues)}`
      : "";

    const safeTranscript =
      typeof body.transcriptText === "string" && body.transcriptText.trim()
        ? scanAndMaskPii(body.transcriptText.slice(0, 3000)).redactedText
        : "";

    const convoContext = safeTranscript
      ? `\nLive voice walkthrough transcript so far:\n${safeTranscript}`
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
      "label": "Field Name as printed on form",
      "suggestedValue": "Exact CAPITAL-LETTER value to copy onto paper",
      "guidance": "Short friendly instruction in ${LANG_LABEL[lang]}",
      "warning": "Optional strict formatting warning"
    }
  ],
  "requiredDocuments": ["List of mandatory supporting documents to carry in ${LANG_LABEL[lang]}"]
}`,
    });

    const interaction = await ai.interactions.create({
      model: "gemini-helium",
      input: inputParts as never,
    } as never);

    const parsed = extractJsonObject(interaction.output_text || "");
    if (!parsed) {
      throw new Error("Could not parse structured checklist from document");
    }

    const fields: ChecklistField[] = Array.isArray(parsed.fields)
      ? parsed.fields
          .filter((f): f is Record<string, unknown> => Boolean(f && typeof f === "object" && !Array.isArray(f)))
          .map((f) => ({
            label: String(f.label ?? "Field").trim() || "Field",
            suggestedValue: String(f.suggestedValue ?? f.suggested_value ?? "").trim(),
            guidance: String(f.guidance ?? "").trim(),
            warning: f.warning ? String(f.warning).trim() : undefined,
          }))
      : [];

    const rawResponse = {
      documentTitle: String(parsed.documentTitle || "Physical Paper Form").trim() || "Physical Paper Form",
      centerType: String(parsed.centerType || "Maha e-Seva Kendra").trim() || "Maha e-Seva Kendra",
      plainSummary: String(parsed.plainSummary || "").trim(),
      riskAlerts: Array.isArray(parsed.riskAlerts)
        ? parsed.riskAlerts.filter((item) => item !== null && item !== undefined).map((s) => String(s).trim()).filter(Boolean)
        : [],
      fields,
      requiredDocuments: Array.isArray(parsed.requiredDocuments)
        ? parsed.requiredDocuments
            .filter((item) => item !== null && item !== undefined)
            .map((s) => String(s).trim())
            .filter(Boolean)
        : ["Aadhaar Card Copy", "Passport Photograph"],
    };

    const { sanitized } = sanitizeChecklistForStorage(rawResponse);
    return NextResponse.json(sanitized);
  } catch (err) {
    console.error("[/api/checklist] Error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to extract form checklist" },
      { status: 500 },
    );
  }
}
