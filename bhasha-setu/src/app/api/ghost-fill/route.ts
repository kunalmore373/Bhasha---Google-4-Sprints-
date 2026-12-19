import { NextResponse } from "next/server";
import { getGenAIClient } from "@/lib/genaiServer";
import type { ChecklistField } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Bhasha-Setu 2.0 Showstopper: "Ghost-Fill" Visual Copy Guide
 * Uses Paid-Tier Nano Banana 3 (gemini-nano-banana-3, v1beta) to overlay:
 *  - Neat blue ballpoint-pen BLOCK LETTERS directly inside the blank boxes of the real form
 *  - Bright RED translucent warning highlights on predatory clauses / pre-checked traps
 *  - Bright GREEN target circles on required signature, thumbprint, or revenue stamp boxes
 */
export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      imageBase64?: string;
      mimeType?: string;
      fields?: ChecklistField[];
      riskAlerts?: string[];
    };

    if (!body.imageBase64) {
      return NextResponse.json({ error: "imageBase64 is required for Ghost-Fill" }, { status: 400 });
    }

    const cleanBase64 = body.imageBase64.includes(",")
      ? body.imageBase64.split(",")[1]
      : body.imageBase64;
    const mimeType = body.mimeType || "image/jpeg";

    const fieldsList = (body.fields ?? [])
      .slice(0, 6)
      .map((f, i) => `${i + 1}. "${f.label}" -> write "${f.suggestedValue || "WRITE IN BLOCK LETTERS"}"`)
      .join("\n");

    const trapsList = (body.riskAlerts ?? [])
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
        {
          type: "image",
          data: cleanBase64,
          mime_type: mimeType,
        },
      ],
      response_format: {
        type: "image",
        mime_type: "image/png",
        image_size: "1K",
      },
    } as never);

    const outImg = interaction.output_image;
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
    const message = err instanceof Error ? err.message : "Failed to generate Ghost-Fill visual guide";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
