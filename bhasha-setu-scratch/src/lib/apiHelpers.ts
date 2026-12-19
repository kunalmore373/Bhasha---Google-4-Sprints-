import type { LanguageCode } from "./types";

export function normalizeLanguage(lang: unknown): LanguageCode {
  return lang === "mr" || lang === "hi" || lang === "en" ? lang : "mr";
}

export async function safeParseJsonBody<T extends Record<string, unknown>>(
  request: Request,
): Promise<{ ok: true; data: T } | { ok: false; error: string }> {
  try {
    const rawText = await request.text();
    if (!rawText.trim()) {
      return { ok: true, data: {} as T };
    }
    const parsed = JSON.parse(rawText);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { ok: false, error: "Request body must be a JSON object" };
    }
    return { ok: true, data: parsed as T };
  } catch {
    return { ok: false, error: "Invalid JSON in request body" };
  }
}

export function parseBase64Image(
  imageBase64: unknown,
  explicitMimeType?: unknown,
): { data: string; mimeType: string } | null {
  if (typeof imageBase64 !== "string") return null;
  const trimmed = imageBase64.trim();
  if (!trimmed) return null;

  let detectedMime: string | null = null;
  let payload = trimmed;

  const dataUrlMatch = trimmed.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,([\s\S]*)$/i);
  if (dataUrlMatch) {
    detectedMime = dataUrlMatch[1].toLowerCase();
    payload = dataUrlMatch[2];
  } else if (trimmed.includes(",")) {
    payload = trimmed.slice(trimmed.indexOf(",") + 1);
  }

  const cleanData = payload.replace(/\s+/g, "");
  if (!cleanData || cleanData.length < 8) return null;
  if (!/^[A-Za-z0-9+/=_-]+$/.test(cleanData)) return null;

  const validExplicitMime =
    typeof explicitMimeType === "string" && /^image\/[a-zA-Z0-9.+-]+$/i.test(explicitMimeType.trim())
      ? explicitMimeType.trim().toLowerCase()
      : null;

  return {
    data: cleanData,
    mimeType: detectedMime || validExplicitMime || "image/jpeg",
  };
}

export function extractJsonObject(text: string): Record<string, unknown> | null {
  if (!text || typeof text !== "string") return null;

  const candidates: string[] = [];
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) {
    candidates.push(fenced[1].trim());
  }
  candidates.push(text.trim());

  for (const candidate of candidates) {
    const start = candidate.indexOf("{");
    if (start === -1) continue;

    // String-aware balanced brace extraction so trailing prose with `{...}` never corrupts valid JSON
    let depth = 0;
    let inString = false;
    let escaped = false;
    for (let i = start; i < candidate.length; i++) {
      const ch = candidate[i];
      if (inString) {
        if (escaped) {
          escaped = false;
        } else if (ch === "\\") {
          escaped = true;
        } else if (ch === '"') {
          inString = false;
        }
        continue;
      }

      if (ch === '"') {
        inString = true;
      } else if (ch === "{") {
        depth++;
      } else if (ch === "}") {
        depth--;
        if (depth === 0) {
          try {
            const parsed = JSON.parse(candidate.slice(start, i + 1));
            if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
              return parsed as Record<string, unknown>;
            }
          } catch {
            // Continue scanning or fall back
          }
          break;
        }
      }
    }

    // Fallback to outer braces if balanced scan failed due to minor formatting quirks
    const end = candidate.lastIndexOf("}");
    if (end > start) {
      try {
        const parsed = JSON.parse(candidate.slice(start, end + 1));
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          return parsed as Record<string, unknown>;
        }
      } catch {
        // Ignore and try next candidate
      }
    }
  }

  return null;
}

export function normalizeCoordinates(
  lat: unknown,
  lng: unknown,
  defaultLat = 18.5204,
  defaultLng = 73.8567,
): { lat: number; lng: number } {
  const parsedLat = typeof lat === "number" ? lat : typeof lat === "string" && lat.trim() ? Number(lat) : NaN;
  const parsedLng = typeof lng === "number" ? lng : typeof lng === "string" && lng.trim() ? Number(lng) : NaN;

  const validLat = Number.isFinite(parsedLat) && parsedLat >= -90 && parsedLat <= 90;
  const validLng = Number.isFinite(parsedLng) && parsedLng >= -180 && parsedLng <= 180;

  if (validLat && validLng) {
    return { lat: parsedLat, lng: parsedLng };
  }
  return { lat: defaultLat, lng: defaultLng };
}

export function isSafeHttpUrl(url: unknown): url is string {
  if (typeof url !== "string" || !url.trim()) return false;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function stripTrailingSentencePunctuation(text: string): string {
  return text.trim().replace(/[.।!?]+$/u, "").trim();
}
