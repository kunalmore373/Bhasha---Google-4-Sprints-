export type LanguageCode = "mr" | "hi" | "en";

export interface LanguageOption {
  code: LanguageCode;
  nativeName: string;
  englishName: string;
  bcp47: string;
  sampleGreeting: string;
  startCta: string;
  tagline: string;
}

export const LANGUAGES: Record<LanguageCode, LanguageOption> = {
  mr: {
    code: "mr",
    nativeName: "मराठी",
    englishName: "Marathi",
    bcp47: "mr-IN",
    sampleGreeting: "मला हा फॉर्म भरायला मदत करा",
    startCta: "फॉर्म स्कॅन सुरू करा",
    tagline: "फक्त कॅमेरा दाखवा आणि बोला — टायपिंगची गरज नाही",
  },
  hi: {
    code: "hi",
    nativeName: "हिन्दी",
    englishName: "Hindi",
    bcp47: "hi-IN",
    sampleGreeting: "मुझे यह फॉर्म भरने में मदद कीजिए",
    startCta: "फॉर्म स्कैन शुरू करें",
    tagline: "बस कैमरा दिखाएं और बोलें — टाइप करने की ज़रूरत नहीं",
  },
  en: {
    code: "en",
    nativeName: "English / Hinglish",
    englishName: "Simple English & Hinglish",
    bcp47: "en-IN",
    sampleGreeting: "Help me fill this form and check hidden clauses",
    startCta: "Start Scanning Form",
    tagline: "Point your camera & speak naturally — zero typing required",
  },
};

export interface RiskSignal {
  key: string;
  label: string;
  localizedLabel: Record<LanguageCode, string>;
  probability: number;
  confidence: number;
  severity: "critical" | "warning" | "info";
}

export interface RiskAuditResult {
  documentType: string;
  documentTypeConfidence: number;
  dangerScore: number; // 0 to 3
  dangerNormalized: number; // 0 to 100
  dangerLevel: "safe" | "caution" | "high_risk" | "predatory_trap";
  dangerConfidence: number;
  signals: RiskSignal[];
  urgentWarning: string | null;
  outputTokens: number;
  latencyMs: number;
  auditedAt: string;
}

export interface ChecklistField {
  label: string;
  suggestedValue: string;
  guidance: string;
  warning?: string;
}

export interface SubmissionCenter {
  name: string;
  address: string;
  type: string;
  distanceText?: string;
  openStatus?: string;
  mapsUrl: string;
}

export interface GroundedCitation {
  title: string;
  url: string;
}

export interface OfficialVerification {
  schemeOrDocName: string;
  officialFee: string;
  deadline: string;
  eligibilitySummary: string;
  antiMiddlemanTip: string;
  citations: GroundedCitation[];
  centers: SubmissionCenter[];
}

export interface FormChecklistRecord {
  id: string;
  createdAt: string;
  language: LanguageCode;
  documentTitle: string;
  plainSummary: string;
  riskAlerts: string[];
  riskAudit?: RiskAuditResult | null;
  fields: ChecklistField[];
  requiredDocuments: string[];
  verification?: OfficialVerification | null;
  nearestCenter?: SubmissionCenter | null;
  originalFrameDataUrl?: string | null;
  ghostFillImageDataUrl?: string | null;
  audioBriefDataUrl?: string | null;
  piiRedactedCount: number;
}

export interface TranscriptEntry {
  id: string;
  source: "user" | "model" | "system";
  text: string;
  timestamp: number;
  isFinal: boolean;
}

export interface DemoFormSpec {
  id: string;
  badge: string;
  title: string;
  subtitle: string;
  expectedTrapSummary: string;
  defaultUserValues: Record<string, string>;
}
