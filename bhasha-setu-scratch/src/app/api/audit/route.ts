import { NextResponse } from "next/server";
import { getGenAIClient } from "@/lib/genaiServer";
import { normalizeLanguage, parseBase64Image, safeParseJsonBody } from "@/lib/apiHelpers";
import type { LanguageCode, RiskAuditResult, RiskSignal } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface SignalMeta {
  key: string;
  label: string;
  localizedLabel: Record<LanguageCode, string>;
  severity: "critical" | "warning" | "info";
  threshold: number;
  instructions: string;
  trueDesc: string;
  falseDesc: string;
}

const AUDIT_CHECKS: SignalMeta[] = [
  {
    key: "has_hidden_auto_debit",
    label: "Auto-Debit / ECS / NACH Consent",
    localizedLabel: {
      mr: "लपलेला Auto-Debit / ECS बँक कपात नियम",
      hi: "छिपा हुआ Auto-Debit / ECS बैंक कटौती नियम",
      en: "Pre-checked Auto-Debit / ECS Mandate",
    },
    severity: "critical",
    threshold: 0.58,
    instructions:
      "Does this document include an automatic bank debit, ECS, NACH mandate, auto-sweep, or pre-checked recurring deduction consent?",
    trueDesc: "Mentions ECS, NACH, auto-debit, standing instruction, or automatic account deduction.",
    falseDesc: "No automatic bank debit or recurring deduction consent.",
  },
  {
    key: "has_predatory_interest",
    label: "High Penal Interest / Hidden Fee",
    localizedLabel: {
      mr: "जास्त दंड व्याज किंवा लपलेले शुल्क (Penal Fee)",
      hi: "अधिक दंड ब्याज या छिपा हुआ शुल्क (Penal Fee)",
      en: "High Penal Interest / Foreclosure / Upfront Fee",
    },
    severity: "critical",
    threshold: 0.58,
    instructions:
      "Does this document mention high penal interest (above 18% p.a.), heavy late fees, bounce charges, foreclosure/pre-closure penalties, or large upfront non-refundable processing fees?",
    trueDesc: "Contains steep interest, late payment penalty, bounce fee, foreclosure fee, or high upfront charge.",
    falseDesc: "Free government form or standard document without punitive financial charges.",
  },
  {
    key: "has_bundled_insurance",
    label: "Bundled Paid Insurance Add-on",
    localizedLabel: {
      mr: "अतिरिक्त सशुल्क विमा (Bundled Insurance) पर्याय",
      hi: "अतिरिक्त सशुल्क बीमा (Bundled Insurance) विकल्प",
      en: "Pre-checked / Bundled Paid Insurance Add-on",
    },
    severity: "critical",
    threshold: 0.58,
    instructions:
      "Does this document bundle or pre-check a paid insurance cover, credit shield, or optional paid SMS/add-on service?",
    trueDesc: "Includes paid insurance add-on, credit shield premium, or pre-checked paid service.",
    falseDesc: "No bundled paid insurance or paid add-on.",
  },
  {
    key: "has_collateral_or_blank_cheque",
    label: "Collateral / Blank Cheque Risk",
    localizedLabel: {
      mr: "तारण (Hypothecation) किंवा कोरा चेक (Blank Cheque) अट",
      hi: "गिरवी (Hypothecation) या खाली चेक (Blank Cheque) शर्त",
      en: "Asset Hypothecation / Blank Security Cheque Demand",
    },
    severity: "critical",
    threshold: 0.58,
    instructions:
      "Does this document ask for asset hypothecation, property collateral, or blank/undated security cheques?",
    trueDesc: "Demands hypothecation, collateral pledge, or blank/undated cheques.",
    falseDesc: "Does not ask for collateral or blank cheques.",
  },
  {
    key: "has_signature_or_thumbprint",
    label: "Signature / Thumbprint Required",
    localizedLabel: {
      mr: "चौकटीत सही किंवा अंगठ्याचा ठसा आवश्यक",
      hi: "बॉक्स के अंदर हस्ताक्षर या अंगूठे का निशान ज़रूरी",
      en: "Mandatory Signature / Thumbprint Inside Box",
    },
    severity: "warning",
    threshold: 0.55,
    instructions:
      "Does this document show a mandatory signature box, specimen signature rule, or left thumbprint box?",
    trueDesc: "Clearly displays a signature line, signature box, or thumbprint requirement.",
    falseDesc: "No signature or thumbprint section visible.",
  },
  {
    key: "has_revenue_stamp",
    label: "Revenue Stamp Required",
    localizedLabel: {
      mr: "रेव्हेन्यू स्टॅम्प (Revenue Stamp) लावून सही करणे आवश्यक",
      hi: "रेवेन्यू स्टैम्प (Revenue Stamp) चिपकाकर हस्ताक्षर ज़रूरी",
      en: "Revenue Stamp Requirement",
    },
    severity: "warning",
    threshold: 0.55,
    instructions: "Does this document require affixing a revenue stamp or stamp duty?",
    trueDesc: "Mentions revenue stamp or affixing stamp.",
    falseDesc: "No revenue stamp mentioned.",
  },
  {
    key: "has_bureaucratic_jargon",
    label: "Complex Legal / Banking Jargon",
    localizedLabel: {
      mr: "कठीण बँकिंग / कायदेशीर शब्द (Indemnity / CKYC)",
      hi: "कठिन बैंकिंग / कानूनी शब्द (Indemnity / CKYC)",
      en: "Complex Legal/Banking Jargon Needs Plain Translation",
    },
    severity: "info",
    threshold: 0.55,
    instructions:
      "Does this document contain formal English bureaucratic/legal jargon such as Indemnity, Hypothecation, CKYC, OVD, Collateral, Standing Instruction, or Domicile?",
    trueDesc: "Contains legal, financial, or bureaucratic English jargon.",
    falseDesc: "Written in simple everyday language.",
  },
  {
    key: "is_suspicious_or_unofficial",
    label: "Possible Scam / Unofficial Format",
    localizedLabel: {
      mr: "संशयास्पद किंवा अनधिकृत दस्तऐवजाची शक्यता",
      hi: "संदिग्ध या अनधिकृत दस्तावेज़ की संभावना",
      en: "Suspicious / Unofficial Demand Signals",
    },
    severity: "critical",
    threshold: 0.65,
    instructions:
      "Does this document show signs of a scam, fake legal threat, or suspicious demand for PIN/OTP/cash without official registration?",
    trueDesc: "Looks fraudulent, threatening, or demands secret PIN/OTP/immediate cash.",
    falseDesc: "Standard form, loan agreement, or welfare application.",
  },
  {
    key: "is_blurry_or_unreadable",
    label: "Image Blur / Low Visibility",
    localizedLabel: {
      mr: "कॅमेरा अस्पष्ट आहे – फोन कागदाजवळ व स्थिर धरा",
      hi: "कैमरा धुंधला है – फ़ोन कागज़ के पास और स्थिर रखें",
      en: "Blurry Frame – Hold Phone Closer & Steady",
    },
    severity: "info",
    threshold: 0.68,
    instructions: "Is the text in this image too blurry, dark, or cut off to read reliably?",
    trueDesc: "Too blurry, obscured, or dark to read key fields.",
    falseDesc: "Text is legible enough to analyze.",
  },
];

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

export async function POST(request: Request) {
  const start = Date.now();
  try {
    const parsedBody = await safeParseJsonBody<{
      imageBase64?: string;
      mimeType?: string;
      language?: LanguageCode;
    }>(request);

    if (!parsedBody.ok) {
      return NextResponse.json({ error: parsedBody.error }, { status: 400 });
    }

    const body = parsedBody.data;
    if (!body.imageBase64) {
      return NextResponse.json({ error: "imageBase64 is required" }, { status: 400 });
    }

    const parsedImage = parseBase64Image(body.imageBase64, body.mimeType);
    if (!parsedImage) {
      return NextResponse.json({ error: "Invalid or empty imageBase64 payload" }, { status: 400 });
    }

    const lang = normalizeLanguage(body.language);
    const ai = getGenAIClient();

    const questions: Record<string, unknown> = {
      document_type: {
        type: "choice",
        instructions: "What type of Indian document or paperwork is shown in this image?",
        criteria: {
          bank_loan_agreement: "Personal, gold, microfinance, or vehicle loan agreement.",
          govt_scheme_form: "Government welfare scheme form like Ladki Bahin, PM-Kisan, ration, pension.",
          bank_kyc_form: "Bank KYC, Re-KYC, account opening, or nominee update form.",
          legal_notice: "Court notice, recovery notice, stamp agreement, or legal letter.",
          utility_bill: "Electricity, water, gas, or property tax bill.",
          other_document: "Any other paper document or unclear image.",
        },
      },
      overall_danger_level: {
        type: "score",
        instructions:
          "Rate the financial or legal trap risk to an Indian citizen signing this document without careful review.",
        criteria: [
          "Safe: Standard free government or informational form with no financial trap.",
          "Caution: Needs careful field checking, signature rules, or minor optional add-ons.",
          "High Risk: Contains paid add-ons, auto-debit consents, or binding indemnity clauses.",
          "Predatory Trap: Contains steep penal fees, pre-checked ECS auto-debit, bundled insurance, hypothecation, or blank cheque demands.",
        ],
      },
    };

    for (const check of AUDIT_CHECKS) {
      questions[check.key] = {
        type: "noul",
        instructions: check.instructions,
        criteria: {
          true_description: check.trueDesc,
          false_description: check.falseDesc,
        },
      };
    }

    const result = await ai.decisions.create({
      model: "gemini-decision-2",
      input: [{ type: "image", data: parsedImage.data, mime_type: parsedImage.mimeType }],
      questions: questions as never,
    } as never);

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const answers = (result.answers ?? {}) as Record<string, any>;
    const docChoice = answers.document_type;
    const dangerAns = answers.overall_danger_level;

    const rawScore = typeof dangerAns?.score === "number" && Number.isFinite(dangerAns.score) ? dangerAns.score : 0;
    const dangerScore = clamp(rawScore, 0, 3);
    let dangerNormalized = clamp(Math.round((dangerScore / 3) * 100), 0, 100);
    const dangerConfidence =
      typeof dangerAns?.confidence === "number" && Number.isFinite(dangerAns.confidence)
        ? clamp(dangerAns.confidence, 0, 1)
        : 0.8;

    let dangerLevel: RiskAuditResult["dangerLevel"] = "safe";
    if (dangerScore >= 2.25) dangerLevel = "predatory_trap";
    else if (dangerScore >= 1.5) dangerLevel = "high_risk";
    else if (dangerScore >= 0.75) dangerLevel = "caution";

    const signals: RiskSignal[] = [];
    for (const check of AUDIT_CHECKS) {
      const ans = answers[check.key];
      const prob = typeof ans?.noul === "number" && Number.isFinite(ans.noul) ? clamp(ans.noul, 0, 1) : 0;
      const conf =
        typeof ans?.confidence === "number" && Number.isFinite(ans.confidence) ? clamp(ans.confidence, 0, 1) : 0;
      if (prob >= check.threshold) {
        signals.push({
          key: check.key,
          label: check.label,
          localizedLabel: check.localizedLabel,
          probability: Number(prob.toFixed(2)),
          confidence: Number(conf.toFixed(2)),
          severity: check.severity,
        });
      }
    }

    signals.sort((a, b) => {
      const sevOrder = { critical: 0, warning: 1, info: 2 };
      if (sevOrder[a.severity] !== sevOrder[b.severity]) {
        return sevOrder[a.severity] - sevOrder[b.severity];
      }
      return b.probability - a.probability;
    });

    const criticalSignals = signals.filter((s) => s.severity === "critical");
    const hasWarningSignals = signals.some((s) => s.severity === "warning");

    // Ensure overall dangerLevel and dangerNormalized never contradict detected critical/warning signals
    if (criticalSignals.length >= 2 && (dangerLevel === "safe" || dangerLevel === "caution")) {
      dangerLevel = "high_risk";
      dangerNormalized = Math.max(dangerNormalized, 67);
    } else if (criticalSignals.length === 1 && (dangerLevel === "safe" || dangerLevel === "caution")) {
      dangerLevel = "high_risk";
      dangerNormalized = Math.max(dangerNormalized, 55);
    } else if (hasWarningSignals && dangerLevel === "safe") {
      dangerLevel = "caution";
      dangerNormalized = Math.max(dangerNormalized, 25);
    }

    let urgentWarning: string | null = null;
    if (criticalSignals.length > 0) {
      const topLabels = criticalSignals
        .slice(0, 2)
        .map((s) => s.localizedLabel[lang])
        .join(" + ");
      urgentWarning =
        lang === "mr"
          ? `थांबा! सही करण्यापूर्वी तपासा: ${topLabels}`
          : lang === "hi"
            ? `रुकिए! हस्ताक्षर से पहले जांचें: ${topLabels}`
            : `STOP! Check before signing: ${topLabels}`;
    }

    const docConfidence =
      typeof docChoice?.confidence === "number" && Number.isFinite(docChoice.confidence)
        ? clamp(docChoice.confidence, 0, 1)
        : 0;

    const payload: RiskAuditResult = {
      documentType: String(docChoice?.choice || "other_document"),
      documentTypeConfidence: Number(docConfidence.toFixed(2)),
      dangerScore: Number(dangerScore.toFixed(2)),
      dangerNormalized,
      dangerLevel,
      dangerConfidence: Number(dangerConfidence.toFixed(2)),
      signals,
      urgentWarning,
      outputTokens: result.usage?.total_output_tokens ?? 0,
      latencyMs: Date.now() - start,
      auditedAt: new Date().toISOString(),
    };

    return NextResponse.json(payload);
  } catch (err) {
    console.error("[/api/audit] Error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to run Trap Shield audit" },
      { status: 500 },
    );
  }
}
