import { NextResponse } from "next/server";
import { getGenAIClient } from "@/lib/genaiServer";
import {
  normalizeLanguage,
  safeParseJsonBody,
  stripTrailingSentencePunctuation,
} from "@/lib/apiHelpers";
import { scanAndMaskPii } from "@/lib/piiGuard";
import type { LanguageCode } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const parsedBody = await safeParseJsonBody<{
      documentTitle?: string;
      plainSummary?: string;
      riskAlerts?: string[];
      requiredDocuments?: string[];
      nearestCenterName?: string;
      language?: LanguageCode;
    }>(request);

    if (!parsedBody.ok) {
      return NextResponse.json({ error: parsedBody.error }, { status: 400 });
    }

    const body = parsedBody.data;
    const lang = normalizeLanguage(body.language);

    const cleanPart = (val: unknown, fallback = ""): string => {
      if (typeof val !== "string" || !val.trim()) return fallback;
      return stripTrailingSentencePunctuation(scanAndMaskPii(val).redactedText);
    };

    const title = cleanPart(body.documentTitle, "Form") || "Form";
    const summaryRaw = typeof body.plainSummary === "string" ? scanAndMaskPii(body.plainSummary.trim()).redactedText : "";
    const topAlert = Array.isArray(body.riskAlerts) ? cleanPart(body.riskAlerts[0]) : "";
    const docs = Array.isArray(body.requiredDocuments)
      ? body.requiredDocuments
          .filter((d): d is string => typeof d === "string" && Boolean(d.trim()))
          .slice(0, 3)
          .map((d) => cleanPart(d))
          .filter(Boolean)
          .join(", ")
      : "";
    const center = cleanPart(body.nearestCenterName);

    let script = "";
    if (lang === "mr") {
      script = [
        `नमस्कार, मी भाषा-सेतू बोलत आहे. <short pause> ${title} साठी तुमची यादी तयार आहे.`,
        summaryRaw,
        topAlert ? `<short pause> विशेष काळजी घ्या: ${topAlert}.` : "",
        docs ? `<short pause> सोबत न्यायची कागदपत्रे: ${docs}.` : "",
        center ? `<short pause> जवळचे केंद्र: ${center}.` : "",
        "शांतपणे फॉर्म भरा आणि अधिकृत पावती नक्की घ्या.",
      ]
        .filter(Boolean)
        .join(" ")
        .replace(/\s+/g, " ")
        .trim();
    } else if (lang === "hi") {
      script = [
        `नमस्ते, मैं भाषा-सेतू बोल रहा हूँ। <short pause> ${title} के लिए आपकी सूची तैयार है।`,
        summaryRaw,
        topAlert ? `<short pause> विशेष सावधानी रखें: ${topAlert}।` : "",
        docs ? `<short pause> साथ ले जाने वाले दस्तावेज़: ${docs}।` : "",
        center ? `<short pause> नज़दीकी केंद्र: ${center}।` : "",
        "शांति से फॉर्म भरें और आधिकारिक रसीद ज़रूर लें।",
      ]
        .filter(Boolean)
        .join(" ")
        .replace(/\s+/g, " ")
        .trim();
    } else {
      script = [
        `Namaste from Bhasha-Setu! <short pause> Your checklist for ${title} is ready.`,
        summaryRaw,
        topAlert ? `<short pause> Important alert: ${topAlert}.` : "",
        docs ? `<short pause> Documents to carry: ${docs}.` : "",
        center ? `<short pause> Nearest submission center: ${center}.` : "",
        "Always ask for an official receipt.",
      ]
        .filter(Boolean)
        .join(" ")
        .replace(/\s+/g, " ")
        .trim();
    }

    const ai = getGenAIClient();
    const interaction = await ai.interactions.create({
      model: "gemini-3.8-flash-lite-tts",
      input: [
        {
          type: "user_input",
          content: [
            {
              type: "text",
              text: script,
              annotations: [
                {
                  type: "speech_metadata",
                  style: "warm, reassuring, patient, crystal-clear Indian voice speaking at a comfortable pace",
                },
              ],
            },
          ],
        },
      ],
      response_format: { type: "audio" },
      generation_config: { speech_config: [{ voice: "Kore" }] },
      api_version: "v1beta",
    } as never);

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let outAudio: { data?: string; mime_type?: string } | null | undefined = interaction.output_audio as any;
    if (!outAudio?.data && Array.isArray(interaction.steps)) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      for (const step of interaction.steps as any[]) {
        if (step?.type === "model_output") {
          for (const block of step.content ?? []) {
            if (block?.type === "audio" && block.data) {
              outAudio = block;
            }
          }
        }
      }
    }
    if (!outAudio?.data) {
      throw new Error("Gemini TTS did not return audio data");
    }

    const mimeType = outAudio.mime_type || "audio/wav";
    return NextResponse.json({
      audioBriefDataUrl: `data:${mimeType};base64,${outAudio.data}`,
      script,
      model: "gemini-3.8-flash-lite-tts",
    });
  } catch (err) {
    console.error("[/api/audio-brief] Error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to generate offline audio brief" },
      { status: 500 },
    );
  }
}
