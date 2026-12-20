import { NextResponse } from "next/server";
import { getGenAIClient } from "@/lib/genaiServer";
import {
  extractJsonObject,
  isSafeHttpUrl,
  normalizeCoordinates,
  normalizeLanguage,
  safeParseJsonBody,
} from "@/lib/apiHelpers";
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
      signal: AbortSignal.timeout(8000),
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
        (isSafeHttpUrl(p.googleMapsUri) ? p.googleMapsUri : null) ||
        `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
          `${p.displayName?.text || centerType} ${p.formattedAddress || ""}`.trim(),
        )}`,
    }));
  } catch {
    return [];
  }
}

export async function POST(request: Request) {
  try {
    const parsedBody = await safeParseJsonBody<{
      documentTitle?: string;
      centerType?: string;
      latitude?: number;
      longitude?: number;
      language?: LanguageCode;
    }>(request);

    if (!parsedBody.ok) {
      return NextResponse.json({ error: parsedBody.error }, { status: 400 });
    }

    const body = parsedBody.data;
    const documentTitle =
      (typeof body.documentTitle === "string" ? body.documentTitle.trim() : "") ||
      "Indian Government Scheme / Bank Form";
    const centerType =
      (typeof body.centerType === "string" ? body.centerType.trim() : "") ||
      "Maha e-Seva Kendra or Bank Branch";
    const { lat, lng } = normalizeCoordinates(body.latitude, body.longitude);
    const lang = normalizeLanguage(body.language);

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

    const addCitation = (title: unknown, url: unknown) => {
      if (!isSafeHttpUrl(url) || citations.length >= 4) return;
      const cleanUrl = url.trim();
      if (citations.some((c) => c.url === cleanUrl)) return;
      const cleanTitle = typeof title === "string" && title.trim() ? title.trim() : "Official Source";
      citations.push({ title: cleanTitle, url: cleanUrl });
    };

    if (searchGrounded.status === "fulfilled") {
      const interaction = searchGrounded.value;
      const parsed = extractJsonObject(interaction.output_text || "");
      if (parsed) parsedRules = parsed;

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      for (const step of (interaction.steps ?? []) as any[]) {
        if (step?.type === "model_output") {
          for (const block of step.content ?? []) {
            for (const ann of block?.annotations ?? []) {
              addCitation(ann?.title || ann?.name, ann?.url);
            }
          }
        } else if (step?.type === "google_search_result") {
          for (const item of step.result ?? []) {
            addCitation(item?.title || item?.name, item?.url);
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
        const parsed = extractJsonObject(fallback.output_text || "");
        if (parsed) parsedRules = parsed;
      } catch {
        // Use localized safe defaults below
      }
    }

    if (citations.length === 0 && isSafeHttpUrl(parsedRules.officialPortalUrl)) {
      addCitation("Official Portal", parsedRules.officialPortalUrl);
    }

    const centers: SubmissionCenter[] = [];
    const addCenter = (candidate: SubmissionCenter) => {
      if (centers.length >= 3) return;
      const normName = candidate.name.trim().toLowerCase();
      if (!normName || centers.some((c) => c.name.trim().toLowerCase() === normName)) return;
      centers.push(candidate);
    };

    if (placesLive.status === "fulfilled" && placesLive.value.length > 0) {
      for (const place of placesLive.value) addCenter(place);
    }

    if (mapsGrounded.status === "fulfilled" && centers.length < 3) {
      const interaction = mapsGrounded.value;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      for (const step of (interaction.steps ?? []) as any[]) {
        if (step?.type === "google_maps_result") {
          for (const mapsEntry of step.result ?? []) {
            for (const place of mapsEntry?.places ?? []) {
              if (typeof place?.name === "string" && place.name.trim()) {
                const name = place.name.trim();
                addCenter({
                  name,
                  address: "Verified Google Maps Location",
                  type: centerType,
                  mapsUrl:
                    (isSafeHttpUrl(place.url) ? place.url : null) ||
                    `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(name)}`,
                });
              }
            }
          }
        } else if (step?.type === "model_output") {
          for (const block of step.content ?? []) {
            for (const ann of block?.annotations ?? []) {
              if (ann?.type === "place_citation" && typeof ann.name === "string" && ann.name.trim()) {
                const name = ann.name.trim();
                addCenter({
                  name,
                  address: "Verified Google Maps Location",
                  type: centerType,
                  mapsUrl:
                    (isSafeHttpUrl(ann.url) ? ann.url : null) ||
                    `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(name)}`,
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

    const nonEmptyStr = (val: unknown): string => (typeof val === "string" ? val.trim() : "");

    const verification: OfficialVerification = {
      schemeOrDocName: nonEmptyStr(parsedRules.schemeOrDocName) || documentTitle,
      officialFee:
        nonEmptyStr(parsedRules.officialFee) ||
        (lang === "mr"
          ? "अधिकृत केंद्रावर तपासा (अनेक सरकारी अर्ज ₹0 मोफत असतात)"
          : lang === "hi"
            ? "आधिकारिक केंद्र पर जांचें (कई सरकारी आवेदन ₹0 मुफ़्त हैं)"
            : "Check official receipt (most govt/RBI KYC forms are ₹0 Free)"),
      deadline:
        nonEmptyStr(parsedRules.deadline) ||
        (lang === "mr"
          ? "सध्या अर्ज सुरू आहेत"
          : lang === "hi"
            ? "आवेदन प्रक्रिया चालू है"
            : "Ongoing / Check official portal"),
      eligibilitySummary:
        nonEmptyStr(parsedRules.eligibilitySummary) ||
        (lang === "mr"
          ? "मूळ आधार कार्ड, पासबुक आणि स्व-साक्षांकित झेरॉक्स सोबत ठेवा."
          : lang === "hi"
            ? "मूल आधार कार्ड, पासबुक और स्व-प्रमाणित कॉपी साथ रखें।"
            : "Carry original Aadhaar/ID, passbook, and self-attested copies."),
      antiMiddlemanTip:
        nonEmptyStr(parsedRules.antiMiddlemanTip) ||
        (lang === "mr"
          ? "कोणत्याही मध्यस्थाला जादा पैसे देऊ नका — अधिकृत पावती (Receipt) नक्की मागा."
          : lang === "hi"
            ? "किसी बिचौलिए को अतिरिक्त पैसे न दें — हमेशा आधिकारिक रसीद मांगें।"
            : "Never pay unauthorized middlemen — always ask for an official printed receipt."),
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
