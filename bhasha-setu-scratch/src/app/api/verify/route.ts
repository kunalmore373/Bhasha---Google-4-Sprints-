import { NextResponse } from "next/server";
import { getGenAIClient } from "@/lib/genaiServer";
import type {
  GroundedCitation,
  LanguageCode,
  OfficialVerification,
  SubmissionCenter,
} from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const LANG_NAMES: Record<LanguageCode, string> = {
  mr: "simple everyday Marathi (Devanagari script)",
  hi: "simple everyday Hindi (Devanagari script)",
  en: "simple Indian English / Hinglish",
};

function extractJsonBlock(text: string): Record<string, unknown> | null {
  try {
    const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
    const raw = fenced ? fenced[1].trim() : text.trim();
    const start = raw.indexOf("{");
    const end = raw.lastIndexOf("}");
    if (start === -1 || end === -1) return null;
    return JSON.parse(raw.slice(start, end + 1));
  } catch {
    return null;
  }
}

async function queryPlacesApiNew(
  centerType: string,
  lat: number,
  lng: number,
): Promise<SubmissionCenter[]> {
  const mapsKey = process.env.GOOGLE_MAPS_API_KEY?.trim();
  if (!mapsKey || mapsKey === "your_google_maps_places_api_key_here") return [];

  try {
    const res = await fetch("https://places.googleapis.com/v1/places:searchText", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": mapsKey,
        "X-Goog-FieldMask":
          "places.displayName,places.formattedAddress,places.googleMapsUri,places.currentOpeningHours.openNow",
      },
      body: JSON.stringify({
        textQuery: `${centerType} near me`,
        maxResultCount: 3,
        locationBias: {
          circle: {
            center: { latitude: lat, longitude: lng },
            radius: 5000.0,
          },
        },
      }),
    });
    if (!res.ok) return [];
    const data = (await res.json()) as {
      places?: Array<{
        displayName?: { text?: string };
        formattedAddress?: string;
        googleMapsUri?: string;
        currentOpeningHours?: { openNow?: boolean };
      }>;
    };

    return (data.places ?? []).slice(0, 3).map((p) => ({
      name: p.displayName?.text || centerType,
      address: p.formattedAddress || "Nearby verified center",
      type: centerType,
      openStatus:
        p.currentOpeningHours?.openNow === true
          ? "Open Now"
          : p.currentOpeningHours?.openNow === false
            ? "Closed Currently"
            : undefined,
      mapsUrl:
        p.googleMapsUri ||
        `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
          `${p.displayName?.text || centerType} ${p.formattedAddress || ""}`,
        )}`,
    }));
  } catch {
    return [];
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      documentTitle?: string;
      centerType?: string;
      latitude?: number;
      longitude?: number;
      language?: LanguageCode;
    };

    const documentTitle = body.documentTitle?.trim() || "Indian Government Scheme / Bank Form";
    const centerType = body.centerType?.trim() || "Maha e-Seva Kendra or Bank Branch";
    const lat = typeof body.latitude === "number" && !Number.isNaN(body.latitude) ? body.latitude : 18.5204;
    const lng = typeof body.longitude === "number" && !Number.isNaN(body.longitude) ? body.longitude : 73.8567;
    const lang: LanguageCode =
      body.language === "mr" || body.language === "hi" || body.language === "en" ? body.language : "mr";

    const ai = getGenAIClient();
    const rulesPrompt = `Verify current official Indian government/RBI rules for this document: "${documentTitle}".
Write all values in ${LANG_NAMES[lang]}.
Return ONLY valid JSON with these exact keys:
{
  "schemeOrDocName": "Official name",
  "officialFee": "Exact official fee in ₹ (e.g. ₹0 Free at Setu / RBI free Re-KYC / official charge)",
  "deadline": "Current status or deadline if applicable",
  "eligibilitySummary": "2 short sentences on key eligibility or KYC rule",
  "antiMiddlemanTip": "1 practical tip so middlemen/agents cannot overcharge the citizen",
  "officialPortalUrl": "Official Indian .gov.in or rbi.org.in URL if known"
}`;

    // Run Google Search grounding (Paid Tier) + Google Maps Places API (New) in parallel
    const [searchGrounded, mapsGrounded, placesLive] = await Promise.allSettled([
      ai.interactions.create({
        model: "gemini-helium",
        input: rulesPrompt,
        tools: [{ type: "google_search" }],
      } as never),
      ai.interactions.create({
        model: "gemini-helium",
        input: `Find top 3 nearest "${centerType}" near ${lat}, ${lng} in India.`,
        tools: [{ type: "google_maps", latitude: lat, longitude: lng }] as never,
      } as never),
      queryPlacesApiNew(centerType, lat, lng),
    ]);

    const citations: GroundedCitation[] = [];
    let parsedRules: Record<string, unknown> = {};

    if (searchGrounded.status === "fulfilled") {
      const interaction = searchGrounded.value;
      const parsed = extractJsonBlock(interaction.output_text || "");
      if (parsed) parsedRules = parsed;

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      for (const step of (interaction.steps ?? []) as any[]) {
        if (step.type === "model_output") {
          for (const block of step.content ?? []) {
            for (const ann of block.annotations ?? []) {
              if (ann.url && citations.length < 4 && !citations.some((c) => c.url === ann.url)) {
                citations.push({ title: ann.title || ann.name || "Official Source", url: ann.url });
              }
            }
          }
        }
      }
    } else {
      // Graceful Free-Tier fallback: run fast ungrounded gemini-helium reasoning
      try {
        const fallback = await ai.interactions.create({
          model: "gemini-helium",
          input: rulesPrompt,
        } as never);
        const parsed = extractJsonBlock(fallback.output_text || "");
        if (parsed) parsedRules = parsed;
      } catch {
        // Use localized safe defaults below
      }
    }

    if (
      citations.length === 0 &&
      typeof parsedRules.officialPortalUrl === "string" &&
      parsedRules.officialPortalUrl.startsWith("http")
    ) {
      citations.push({ title: "Official Portal", url: parsedRules.officialPortalUrl });
    }

    const centers: SubmissionCenter[] = [];
    if (placesLive.status === "fulfilled" && placesLive.value.length > 0) {
      centers.push(...placesLive.value);
    }

    if (mapsGrounded.status === "fulfilled" && centers.length < 3) {
      const interaction = mapsGrounded.value;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      for (const step of (interaction.steps ?? []) as any[]) {
        if (step.type === "model_output") {
          for (const block of step.content ?? []) {
            for (const ann of block.annotations ?? []) {
              if (ann.type === "place_citation" && ann.name && !centers.some((c) => c.name === ann.name) && centers.length < 3) {
                centers.push({
                  name: ann.name,
                  address: "Verified Google Maps Location",
                  type: centerType,
                  mapsUrl:
                    ann.url ||
                    `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(ann.name)}`,
                });
              }
            }
          }
        }
      }
    }

    if (centers.length === 0) {
      centers.push({
        name: `Nearest ${centerType}`,
        address: `Near your location (${lat.toFixed(3)}, ${lng.toFixed(3)})`,
        type: centerType,
        mapsUrl: `https://www.google.com/maps/search/${encodeURIComponent(centerType)}/@${lat},${lng},14z`,
      });
    }

    const verification: OfficialVerification = {
      schemeOrDocName: String(parsedRules.schemeOrDocName || documentTitle),
      officialFee: String(
        parsedRules.officialFee ||
          (lang === "mr"
            ? "अधिकृत केंद्रावर तपासा (अनेक सरकारी अर्ज ₹0 मोफत असतात)"
            : lang === "hi"
              ? "आधिकारिक केंद्र पर जांचें (कई सरकारी आवेदन ₹0 मुफ़्त हैं)"
              : "Check official receipt (most govt/RBI KYC forms are ₹0 Free)"),
      ),
      deadline: String(
        parsedRules.deadline ||
          (lang === "mr" ? "सध्या अर्ज सुरू आहेत" : lang === "hi" ? "आवेदन प्रक्रिया चालू है" : "Ongoing / Check official portal"),
      ),
      eligibilitySummary: String(
        parsedRules.eligibilitySummary ||
          (lang === "mr"
            ? "मूळ आधार कार्ड, पासबुक आणि स्व-साक्षांकित झेरॉक्स सोबत ठेवा."
            : lang === "hi"
              ? "मूल आधार कार्ड, पासबुक और स्व-प्रमाणित कॉपी साथ रखें।"
              : "Carry original Aadhaar/ID, passbook, and self-attested copies."),
      ),
      antiMiddlemanTip: String(
        parsedRules.antiMiddlemanTip ||
          (lang === "mr"
            ? "कोणत्याही मध्यस्थाला जादा पैसे देऊ नका — अधिकृत पावती (Receipt) नक्की मागा."
            : lang === "hi"
              ? "किसी बिचौलिए को अतिरिक्त पैसे न दें — हमेशा आधिकारिक रसीद मांगें।"
              : "Never pay unauthorized middlemen — always ask for an official printed receipt."),
      ),
      citations,
      centers,
    };

    return NextResponse.json(verification);
  } catch (err) {
    console.error("[/api/verify] Error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Verification failed" },
      { status: 500 },
    );
  }
}
