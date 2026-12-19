import { NextResponse } from "next/server";
import { getGenAIClient } from "@/lib/genaiServer";
import { parseBase64Image, safeParseJsonBody } from "@/lib/apiHelpers";
import { sanitizeChecklistForStorage } from "@/lib/piiGuard";
import type { ChecklistField } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const parsedBody = await safeParseJsonBody<{
      imageBase64?: string;
      mimeType?: string;
      fields?: ChecklistField[];
      riskAlerts?: string[];
    }>(request);

    if (!parsedBody.ok) {
      return NextResponse.json({ error: parsedBody.error }, { status: 400 });
    }

    const body = parsedBody.data;
    if (!body.imageBase64) {
      return NextResponse.json({ error: "imageBase64 is required for Ghost-Fill" }, { status: 400 });
    }

    const parsedImage = parseBase64Image(body.imageBase64, body.mimeType);
    if (!parsedImage) {
      return NextResponse.json(
        { error: "Invalid or empty imageBase64 payload for Ghost-Fill" },
        { status: 400 },
      );
    }

    const safeFields = Array.isArray(body.fields)
      ? sanitizeChecklistForStorage(
          body.fields.filter((f): f is ChecklistField => Boolean(f && typeof f === "object")),
        ).sanitized
      : [];

    const safeAlerts = Array.isArray(body.riskAlerts)
      ? sanitizeChecklistForStorage(
          body.riskAlerts.filter((t): t is string => typeof t === "string" && Boolean(t.trim())),
        ).sanitized
      : [];

    const fieldsList = safeFields
      .slice(0, 6)
      .map((f, i) => `${i + 1}. "${f.label || "Field"}" -> write "${f.suggestedValue || "WRITE IN BLOCK LETTERS"}"`)
      .join("\n");

    const trapsList = safeAlerts
      .slice(0, 4)
      .map((t) => `- ${t}`)
      .join("\n");

    const prompt = `Edit this exact photographed Indian paper form to create a crystal-clear visual "Ghost-Fill Copy Guide" for a citizen copying onto paper:

1. KEEP the exact original document layout, headings, borders, and printed text completely intact and sharp.
2. BLUE PEN GHOST-FILL: Inside each corresponding blank white input box on the form, neatly write the exact suggested text in clean royal-blue handwritten BLOCK LETTERS (like a helpful guide pen):
${fieldsList || "- Write applicant details neatly in blue BLOCK LETTERS inside each blank white field box."}
3. RED TRAP HIGHLIGHTS: Draw crisp bright RED translucent highlight boxes with small red "! CHECK / UNCHECK" callout badges directly over any dangerous clauses, high penalty fees (e.g. 36% penal interest), pre-checked Auto-Debit / ECS checkboxes, or bundled paid insurance add-ons:
${trapsList || "- Highlight any hidden penalty fees or pre-checked auto-debit/insurance checkboxes in red."}
4. GREEN SIGNATURE TARGETS: Draw clean bright GREEN outline boxes with a small green "SIGN HERE" / "PHOTO HERE" badge around the required applicant signature box, thumbprint box, or passport photo box.
5. Make every annotation ultra-legible, clean, uncluttered, and aligned precisely with the printed form boxes.`;

    const ai = getGenAIClient();
    const interaction = await ai.interactions.create({
      model: "gemini-nano-banana-3",
      input: [
        { type: "text", text: prompt },
        { type: "image", data: parsedImage.data, mime_type: parsedImage.mimeType },
      ],
      response_format: {
        type: "image",
        mime_type: "image/png",
        image_size: "1K",
      },
      api_version: "v1beta",
    } as never);

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let outImg: { data?: string; mime_type?: string } | null | undefined = interaction.output_image as any;
    if (!outImg?.data && Array.isArray(interaction.steps)) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      for (const step of interaction.steps as any[]) {
        if (step?.type === "model_output") {
          for (const block of step.content ?? []) {
            if (block?.type === "image" && block.data) {
              outImg = block;
            }
          }
        }
      }
    }
    if (!outImg?.data) {
      throw new Error("Nano Banana 3 did not return an annotated image");
    }

    const outMime = outImg.mime_type || "image/png";
    return NextResponse.json({
      ghostFillImageDataUrl: `data:${outMime};base64,${outImg.data}`,
      model: "gemini-nano-banana-3",
    });
  } catch (err) {
    console.error("[/api/ghost-fill] Error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to generate Ghost-Fill visual guide" },
      { status: 500 },
    );
  }
}
