export interface PiiScanResult {
  hasPii: boolean;
  detectedTypes: string[];
  redactedText: string;
  redactionCount: number;
}

const AADHAAR_REGEX = /\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g;
const PAN_REGEX = /\b[A-Z]{5}\d{4}[A-Z]\b/gi;
const CARD_REGEX = /\b(?:\d{4}[\s-]?){3}\d{4}\b/g;
// Match CVV/CVC (3-4 digits), OTP (4-8 digits), explicit ATM/Bank/UPI/MPIN (4-6 digits),
// or bare 4-digit PIN — without falsely wiping out 6-digit Indian Postal PIN codes (e.g. "PIN: 413102").
const SECRET_CODE_REGEX =
  /\b(?:(?:cvv|cvc)[\s:=#-]*\d{3,4}|(?:otp|one[\s-]?time[\s-]?password)[\s:=#-]*\d{4,8}|(?:(?:atm|bank|upi|card|debit|credit)[\s-]*pin|mpin)[\s:=#-]*\d{4,6}|pin(?!\s*code)[\s:=#-]*\d{4}(?!\d))\b/gi;

export function scanAndMaskPii(input: string): PiiScanResult {
  if (!input) {
    return { hasPii: false, detectedTypes: [], redactedText: "", redactionCount: 0 };
  }

  const detected = new Set<string>();
  let count = 0;
  let redacted = input;

  redacted = redacted.replace(CARD_REGEX, (match) => {
    detected.add("Bank Card");
    count++;
    const digits = match.replace(/\D/g, "");
    return `XXXX-XXXX-XXXX-${digits.slice(-4)}`;
  });

  redacted = redacted.replace(AADHAAR_REGEX, (match) => {
    detected.add("Aadhaar Number");
    count++;
    const digits = match.replace(/\D/g, "");
    return `XXXX-XXXX-${digits.slice(-4)}`;
  });

  redacted = redacted.replace(PAN_REGEX, (match) => {
    detected.add("PAN Number");
    count++;
    return `${match.slice(0, 2).toUpperCase()}XXX${match.slice(-2).toUpperCase()}`;
  });

  redacted = redacted.replace(SECRET_CODE_REGEX, () => {
    detected.add("PIN/CVV/OTP");
    count++;
    return "[REDACTED-SECRET]";
  });

  return {
    hasPii: count > 0,
    detectedTypes: Array.from(detected),
    redactedText: redacted,
    redactionCount: count,
  };
}

export function sanitizeChecklistForStorage<T>(obj: T): { sanitized: T; redactions: number } {
  let totalRedactions = 0;

  function walk(val: unknown): unknown {
    if (typeof val === "string") {
      if (val.startsWith("data:image/") || val.startsWith("data:audio/")) {
        return val;
      }
      const res = scanAndMaskPii(val);
      totalRedactions += res.redactionCount;
      return res.redactedText;
    }
    if (Array.isArray(val)) return val.map(walk);
    if (val && typeof val === "object") {
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
        out[k] = walk(v);
      }
      return out;
    }
    return val;
  }

  return { sanitized: walk(obj) as T, redactions: totalRedactions };
}
