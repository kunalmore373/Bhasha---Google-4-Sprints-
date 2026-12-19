import { NextResponse } from "next/server";
import { getGenAIClient } from "@/lib/genaiServer";
import type { ChecklistField } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export interface SpatialGhostAnnotation {
  kind: "fill" | "trap" | "sign";
  label: string;
  text: string;
  /** Normalized 0..1000 bounding box [ymin, xmin, ymax, xmax] */
  box: [number, number, number, number];
}

function parseAnnotationsJson(rawText: string): SpatialGhostAnnotation[] {
  try {
    const fenced = rawText.match(/```(?:json)?\s*([\s\S]*?)```/i);
    const cleaned = fenced ? fenced[1].trim() : rawText.trim();
    const s = cleaned.indexOf("{");
    const e = cleaned.lastIndexOf("}");
    if (s === -1 || e === -1) return [];
    const parsed = JSON.parse(cleaned.slice(s, e + 1)) as {
      annotations?: Array<{
        kind?: string;
        label?: string;
        text?: string;
        box_2d?: number[];
        box?: number[];
      }>;
    };
    return (parsed.annotations ?? [])
      .map((a) => {
        const coords = a.box_2d ?? a.box;
        if (!Array.isArray(coords) || coords.length !== 4) return null;
        const kind = a.kind === "trap" || a.kind === "sign" ? a.kind : "fill";
        return {
          kind,
          label: String(a.label ?? ""),
          text: String(a.text ?? ""),
          box: [
            Math.max(0, Math.min(1000, Number(coords[0]) || 0)),
            Math.max(0, Math.min(1000, Number(coords[1]) || 0)),
            Math.max(0, Math.min(1000, Number(coords[2]) || 0)),
            Math.max(0, Math.min(1000, Number(coords[3]) || 0)),
          ] as [number, number, number, number],
        };
      })
      .filter((x): x is SpatialGhostAnnotation => x !== null);
  } catch {
    return [];
  }
}

/**
 * Ghost-Fill Visual Copy Guide Engine:
 *  Tier 1 (Paid Tier): Native pixel-edited Ghost-Fill image via Nano Banana 3 (gemini-nano-banana-3)
 *  Tier 2 (Automatic Free-Tier Fallback): Spatial Vision coordinate detection via gemini-helium
 *  returning exact [ymin, xmin, ymax, xmax] bounding boxes rendered directly onto the form canvas!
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

    const ai = getGenAIClient();

    // 1. Try Paid-Tier Nano Banana 3 first (fast direct REST check to avoid 30s SDK retry delays on Free Tier 429)
    try {
      const apiKey = process.env.GEMINI_API_KEY?.trim() || "";
      const editPrompt = `Edit this exact photographed Indian paper form to create a crystal-clear visual "Ghost-Fill Copy Guide":
1. KEEP the exact original document layout, headings, borders, and printed text completely intact.
2. BLUE PEN GHOST-FILL: Inside each blank white input box, neatly write the exact suggested text in royal-blue handwritten BLOCK LETTERS:
${fieldsList || "- Write applicant details neatly in blue BLOCK LETTERS inside blank field boxes."}
3. RED TRAP HIGHLIGHTS: Draw bright RED translucent boxes with small red "! TRAP / UNCHECK" badges over hidden penalties, auto-debit checkboxes, or bundled insurance:
${trapsList || "- Highlight risky clauses or pre-checked boxes in red."}
4. GREEN SIGNATURE TARGETS: Draw bright GREEN outlines with "SIGN HERE" / "PHOTO HERE" badges around signature, thumbprint, or passport photo boxes.`;

      const nbRes = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          model: "gemini-nano-banana-3",
          input: [
            { type: "text", text: editPrompt },
            { type: "image", data: cleanBase64, mime_type: mimeType },
          ],
          response_format: {
            type: "image",
            mime_type: "image/png",
            image_size: "1K",
          },
        }),
      });

      if (nbRes.ok) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const nbData = (await nbRes.json()) as any;
        for (const step of nbData.steps ?? []) {
          if (step.type === "model_output") {
            for (const block of step.content ?? []) {
              if (block.type === "image" && block.data) {
                const outMime = block.mime_type || "image/png";
                return NextResponse.json({
                  ghostFillImageDataUrl: `data:${outMime};base64,${block.data}`,
                  model: "gemini-nano-banana-3",
                });
              }
            }
          }
        }
      }
    } catch {
      // Fall through cleanly to Spatial Vision Overlay
    }

    // 2. Automatic Zero-Failure Spatial Vision Overlay via gemini-helium
    const spatialPrompt = `You are a precision document layout analyzer. Look closely at this Indian paper form image and locate the exact 2D bounding boxes (normalized 0 to 1000 as [ymin, xmin, ymax, xmax]) for:
- Every blank white input box where the citizen should write an answer (kind: "fill"), pairing it with the exact CAPITAL-LETTER value from:
${fieldsList || "1. Applicant Name -> RAMESH SHANKAR PATIL\n2. Village/City -> BARAMATI, PUNE 413102"}
- Every predatory fine-print clause, high penalty fee, pre-checked Auto-Debit/ECS checkbox, or bundled paid insurance add-on (kind: "trap"), with a short warning badge text like "TRAP: 36% PENAL FEE" or "UNCHECK AUTO-DEBIT".
- Every required Applicant Signature box, Thumbprint box, Revenue Stamp box, or Passport Photo box (kind: "sign"), with short text like "SIGN INSIDE BOX" or "PASTE PHOTO".

Return ONLY valid JSON:
{
  "annotations": [
    { "kind": "fill", "label": "Applicant Name", "text": "RAMESH SHANKAR PATIL", "box_2d": [155, 322, 195, 940] },
    { "kind": "trap", "label": "Auto-Debit", "text": "! UNCHECK AUTO-DEBIT", "box_2d": [630, 60, 685, 930] },
    { "kind": "sign", "label": "Signature", "text": "SIGN INSIDE BOX", "box_2d": [760, 58, 900, 455] }
  ]
}`;

    const vision = await ai.interactions.create({
      model: "gemini-helium",
      input: [
        { type: "image", data: cleanBase64, mime_type: mimeType },
        { type: "text", text: spatialPrompt },
      ],
    } as never);

    const annotations = parseAnnotationsJson(vision.output_text || "");
    if (annotations.length === 0) {
      throw new Error("Could not detect form boxes for Ghost-Fill overlay");
    }

    return NextResponse.json({
      ghostFillAnnotations: annotations,
      model: "gemini-helium-spatial-vision",
    });
  } catch (err) {
    console.error("[/api/ghost-fill] Error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to generate Ghost-Fill visual guide" },
      { status: 500 },
    );
  }
}
