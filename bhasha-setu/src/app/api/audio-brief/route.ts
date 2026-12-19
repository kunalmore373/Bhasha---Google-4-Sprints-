import { NextResponse } from "next/server";
import { getGenAIClient } from "@/lib/genaiServer";
import type { LanguageCode } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Generates an offline-playable 25-second Marathi / Hindi / Hinglish audio brief
 * using Gemini 3.8 Flash-Lite TTS (v1beta, returns complete RIFF audio/wav!).
 */
export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      documentTitle?: string;
      plainSummary?: string;
      riskAlerts?: string[];
      requiredDocuments?: string[];
      nearestCenterName?: string;
      language?: LanguageCode;
    };

    const lang: LanguageCode =
      body.language === "mr" || body.language === "hi" || body.language === "en"
        ? body.language
        : "mr";

    const title = body.documentTitle || "Form";
    const summary = body.plainSummary || "";
    const topAlert = body.riskAlerts?.[0] || "";
    const docs = (body.requiredDocuments ?? []).slice(0, 3).join(", ");
    const center = body.nearestCenterName || "";

    let script = "";
    if (lang === "mr") {
      script = `नमस्कार, मी भाषा-सेतू बोलत आहे. <short pause> ${title} साठी तुमची यादी तयार आहे. ${summary} ${
        topAlert ? `<short pause> विशेष काळजी घ्या: ${topAlert}.` : ""
      } ${docs ? `<short pause> सोबत न्यायची कागदपत्रे: ${docs}.` : ""} ${
        center ? `<short pause> जवळचे केंद्र: ${center}.` : ""
      } शांतपणे फॉर्म भरा आणि अधिकृत पावती नक्की घ्या.`;
    } else if (lang === "hi") {
      script = `नमस्ते, मैं भाषा-सेतू बोल रहा हूँ। <short pause> ${title} के लिए आपकी सूची तैयार है। ${summary} ${
        topAlert ? `<short pause> विशेष सावधानी रखें: ${topAlert}।` : ""
      } ${docs ? `<short pause> साथ ले जाने वाले दस्तावेज़: ${docs}।` : ""} ${
        center ? `<short pause> नज़दीकी केंद्र: ${center}।` : ""
      } शांति से फॉर्म भरें और आधिकारिक रसीद ज़रूर लें।`;
    } else {
      script = `Namaste from Bhasha-Setu! <short pause> Your checklist for ${title} is ready. ${summary} ${
        topAlert ? `<short pause> Important alert: ${topAlert}.` : ""
      } ${docs ? `<short pause> Documents to carry: ${docs}.` : ""} ${
        center ? `<short pause> Nearest submission center: ${center}.` : ""
      } Always ask for an official receipt.`;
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
      generation_config: {
        speech_config: [{ voice: "Kore" }],
      },
    } as never);

    const outAudio = interaction.output_audio;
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
    const message = err instanceof Error ? err.message : "Failed to generate offline audio brief";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
