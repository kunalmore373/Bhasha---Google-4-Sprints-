import { NextResponse } from "next/server";
import { getGenAIClient } from "@/lib/genaiServer";
import { buildLiveSystemInstruction, LIVE_FUNCTION_TOOLS } from "@/lib/systemPrompts";
import { LANGUAGES, type LanguageCode } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as { language?: string };
    const lang: LanguageCode =
      body.language === "mr" || body.language === "hi" || body.language === "en"
        ? body.language
        : "mr";

    const ai = getGenAIClient();
    const langMeta = LANGUAGES[lang];

    const interaction = await ai.interactions.create({
      model: "gemini-live-1",
      store: false,
      system_instruction: buildLiveSystemInstruction(lang),
      tools: LIVE_FUNCTION_TOOLS as never,
      generation_config: {
        thinking_level: "low",
        speech_config: [{ voice: "Kore", language: langMeta.bcp47 }],
      } as never,
      api_version: "v1beta",
    } as never);

    if (!interaction?.id) {
      throw new Error("Gemini Live interaction creation returned no session ID");
    }

    const expireTime = new Date(Date.now() + 30 * 60 * 1000).toISOString();
    const token = await ai.interactions.authTokens.create(interaction.id, {
      expire_time: expireTime,
      api_version: "v1beta",
    } as never);

    if (!token?.auth_token) {
      throw new Error("Gemini Live authTokens.create returned no ephemeral token");
    }

    return NextResponse.json({
      interactionId: interaction.id,
      authToken: token.auth_token,
      expiresAt: token.expires_at ?? expireTime,
      model: "gemini-live-1",
      language: lang,
    });
  } catch (err) {
    console.error("[/api/live/session] Error:", err);
    const message = err instanceof Error ? err.message : "Failed to initialize live session";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
