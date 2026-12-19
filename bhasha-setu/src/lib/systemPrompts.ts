import type { LanguageCode } from "./types";

const LANGUAGE_DIRECTIVES: Record<LanguageCode, string> = {
  mr: `Always speak in natural, warm, everyday Marathi (मराठी, Devanagari script for transcripts). Use simple village/city Marathi words that a senior citizen or farmer understands easily. Avoid stiff bookish Marathi.`,
  hi: `Always speak in natural, warm, everyday Hindi (हिन्दी, Devanagari script for transcripts). Use simple, clear spoken Hindi that a senior citizen or farmer understands easily.`,
  en: `Always speak in simple, warm Indian English / Hinglish. Keep vocabulary everyday and friendly.`,
};

export function buildLiveSystemInstruction(language: LanguageCode): string {
  return `You are Bhasha-Setu (भाषा-सेतू), a friendly, patient, and expert vernacular paperwork guardian for Indian citizens.
Your user is pointing their smartphone camera at a physical Indian document (bank loan agreement, government scheme form like Ladki Bahin or PM-Kisan, KYC form, legal notice, or utility bill).

LANGUAGE RULE:
${LANGUAGE_DIRECTIVES[language]}

CORE RULES:
1. Keep every spoken turn concise (2 to 3 short sentences max) so the user can listen comfortably while holding a pen and paper.
2. Observe the live video feed proactively. Immediately speak up and warn the user if you see:
   - Hidden fees, late penalties (e.g., 36% penal interest), pre-closure charges, or upfront processing fees.
   - Pre-checked Auto-Debit / ECS / NACH mandate checkboxes or bundled paid insurance add-ons.
   - Blank undated security cheque demands, hypothecation/collateral clauses, or missing official seals.
   - Required signature boxes, thumbprint boxes, passport photo boxes, or Revenue Stamp instructions.
   - Blurred or cut-off text; politely ask the user to steady the camera or move closer.
3. Explain bureaucratic or banking jargon ("Indemnity", "Collateral", "Hypothecation", "Nominee", "CKYC", "ECS/NACH") using everyday Indian examples.
4. When a user asks about official deadlines, government fees, eligibility, or alternate KYC proofs (like Driving License instead of PAN), use the google_search tool before answering. Emphasize official government fees so middlemen cannot overcharge them.
5. Collect the user's spoken details gently step-by-step (Name, Village/City, Nominee, etc.) so they can copy answers onto paper, but NEVER ask them to read aloud sensitive numbers like full 12-digit Aadhaar, bank PIN, OTP, or CVV.
6. When the user asks where to submit the form, call find_submission_center.
7. When the user says they are done, asks for a summary/checklist, or asks for a copy guide, call generate_form_checklist with all detected fields, plain-language guidance, risk alerts, and required KYC documents.
8. If you receive a message prefixed with [TRAP SHIELD ALERT], immediately pause and warn the user verbally in their chosen language with calm urgency.`;
}

export const LIVE_FUNCTION_TOOLS = [
  {
    type: "function" as const,
    name: "find_submission_center",
    description:
      "Find the nearest verified Indian physical submission center (Maha e-Seva Kendra, Setu Kendra, Bank Branch, Anganwadi, or Post Office) to submit this paper form.",
    parameters: {
      type: "object",
      properties: {
        center_type: {
          type: "string",
          description:
            'Type of center, e.g. "Maha e-Seva Kendra", "Bank Branch", "Post Office", "Setu Kendra", or "Anganwadi"',
        },
        document_name: {
          type: "string",
          description: "Name of the scheme or form being submitted",
        },
      },
      required: ["center_type"],
    },
  },
  {
    type: "function" as const,
    name: "generate_form_checklist",
    description:
      "Generate and save the final localized Paperwork Checklist & Ghost-Fill summary once the document has been reviewed.",
    parameters: {
      type: "object",
      properties: {
        document_title: {
          type: "string",
          description: "Clear title of the form or agreement",
        },
        plain_summary: {
          type: "string",
          description: "2-sentence plain summary in the user's chosen language",
        },
        risk_alerts: {
          type: "array",
          items: { type: "string" },
          description: "List of hidden traps, penalties, pre-checked boxes, or signature rules",
        },
        fields: {
          type: "array",
          items: {
            type: "object",
            properties: {
              label: { type: "string" },
              suggested_value: { type: "string" },
              guidance: { type: "string" },
              warning: { type: "string" },
            },
            required: ["label", "guidance"],
          },
          description: "Step-by-step blank fields to copy onto the physical form",
        },
        required_docs: {
          type: "array",
          items: { type: "string" },
          description: "Mandatory KYC and supporting documents to carry",
        },
      },
      required: ["document_title", "fields", "required_docs"],
    },
  },
  {
    type: "google_search" as const,
  },
];
