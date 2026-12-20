"use client";

import { useState } from "react";
import { ShieldAlert, ShieldCheck, Shield, ChevronDown, ChevronUp } from "lucide-react";
import type { LanguageCode, RiskAuditResult } from "@/lib/types";

interface RiskShieldBannerProps {
  audit: RiskAuditResult | null;
  auditing: boolean;
  language: LanguageCode;
  onRunAudit: () => void;
}

export function RiskShieldBanner({
  audit,
  auditing,
  language,
  onRunAudit,
}: RiskShieldBannerProps) {
  const [expanded, setExpanded] = useState(false);

  if (!audit && !auditing) {
    return (
      <button
        type="button"
        onClick={onRunAudit}
        className="w-full flex items-center justify-between gap-3 rounded-2xl bg-white border border-[#E6DDD0] px-4 py-3 text-left shadow-sm transition hover:border-[#C2410C]/40 hover:bg-[#FFFBF5]"
      >
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FFF3E6] text-[#C2410C]">
            <Shield className="h-4 w-4" />
          </div>
          <div>
            <p className="text-xs font-bold text-[#1C1917]">
              {language === "mr"
                ? "धोकादायक अटी तपासणी (Clause Check)"
                : language === "hi"
                  ? "छिपी शर्तों की जांच (Clause Check)"
                  : "Hidden Clause & Trap Check"}
            </p>
            <p className="text-[11px] text-[#57534E]">
              {language === "mr"
                ? "लपलेले दंड व Auto-Debit तपासण्यासाठी क्लिक करा"
                : language === "hi"
                  ? "छिपे शुल्क और Auto-Debit जांचने के लिए क्लिक करें"
                  : "Scan page for hidden fees, auto-debit & traps"}
            </p>
          </div>
        </div>
        <span className="shrink-0 rounded-full bg-[#FFF3E6] px-3 py-1 text-[11px] font-bold text-[#C2410C]">
          Check
        </span>
      </button>
    );
  }

  if (auditing && !audit) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="w-full flex items-center gap-3 rounded-2xl bg-[#FFFBF5] border border-[#FDBA74] px-4 py-3 shadow-sm"
      >
        <div className="h-4 w-4 animate-spin rounded-full border-2 border-[#C2410C] border-t-transparent" />
        <p className="text-xs font-semibold text-[#9A3412]">
          {language === "mr"
            ? "कागदावरील लपलेले नियम तपासत आहोत..."
            : language === "hi"
              ? "कागज़ की छिपी शर्तें जांची जा रही हैं..."
              : "Checking fine print for hidden clauses..."}
        </p>
      </div>
    );
  }

  if (!audit) return null;

  const signals = Array.isArray(audit.signals) ? audit.signals : [];
  const dangerPct = Number.isFinite(audit.dangerNormalized) ? Math.round(audit.dangerNormalized) : 0;
  const confPct = Number.isFinite(audit.dangerConfidence) ? Math.round(audit.dangerConfidence * 100) : 80;
  const latencyMs = Number.isFinite(audit.latencyMs) ? Math.round(audit.latencyMs) : 0;
  const outputTokens = Number.isFinite(audit.outputTokens) ? audit.outputTokens : 0;

  const isPredatory = audit.dangerLevel === "predatory_trap" || audit.dangerLevel === "high_risk";
  const isCaution = audit.dangerLevel === "caution";

  const containerStyle = isPredatory
    ? "bg-[#FEF2F2] border-[#FCA5A5]"
    : isCaution
      ? "bg-[#FFFBEB] border-[#FCD34D]"
      : "bg-[#ECFDF3] border-[#86EFAC]";

  const badgeStyle = isPredatory
    ? "bg-[#B91C1C] text-white"
    : isCaution
      ? "bg-[#B45309] text-white"
      : "bg-[#166534] text-white";

  const statusLabel = isPredatory
    ? language === "mr"
      ? "धोका आढळला"
      : language === "hi"
        ? "सावधान! जोखिम मिला"
        : "Risk Found"
    : isCaution
      ? language === "mr"
        ? "काळजीपूर्वक वाचा"
        : language === "hi"
          ? "ध्यान से पढ़ें"
          : "Check Carefully"
      : language === "mr"
        ? "सुरक्षित फॉर्म"
        : language === "hi"
          ? "सुरक्षित फॉर्म"
          : "Looks Safe";

  const firstSignalLabel = signals[0]?.localizedLabel?.[language] || signals[0]?.label;

  return (
    <div className={`w-full rounded-2xl border shadow-sm transition-all ${containerStyle}`}>
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded((v) => !v)}
        className="w-full flex items-center justify-between gap-2.5 px-4 py-3 text-left"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
              isPredatory
                ? "bg-[#FEE2E2] text-[#B91C1C]"
                : isCaution
                  ? "bg-[#FEF3C7] text-[#B45309]"
                  : "bg-[#DCFCE7] text-[#166534]"
            }`}
          >
            {isPredatory ? <ShieldAlert className="h-4 w-4" /> : <ShieldCheck className="h-4 w-4" />}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${badgeStyle}`}
              >
                {statusLabel} • {dangerPct}%
              </span>
              <span className="text-[11px] text-[#57534E]">
                {confPct}% certainty • {latencyMs}ms
              </span>
            </div>
            <p className="mt-1 truncate text-xs font-semibold text-[#1C1917]">
              {audit.urgentWarning ||
                (firstSignalLabel ??
                  (language === "mr"
                    ? "कोणतीही मोठी धोकादायक अट आढळली नाही"
                    : language === "hi"
                      ? "कोई बड़ी जोखिम शर्त नहीं मिली"
                      : "No hidden penalty or trap clauses found on this page"))}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0 text-[#57534E]">
          {auditing && (
            <div className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-[#C2410C] border-t-transparent" />
          )}
          {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </div>
      </button>

      {expanded && (
        <div className="border-t border-black/10 px-4 py-3 space-y-2 bg-white/60 rounded-b-2xl">
          <div className="flex items-center justify-between text-[11px] text-[#57534E]">
            <span>Calibrated 11-clause review ({outputTokens} output tokens)</span>
            <button
              type="button"
              onClick={onRunAudit}
              disabled={auditing}
              className="rounded-lg bg-white border border-[#E6DDD0] px-2.5 py-1 text-[11px] font-semibold text-[#1C1917] hover:bg-[#FAF7F2] disabled:opacity-50"
            >
              Re-check
            </button>
          </div>

          {signals.length === 0 ? (
            <p className="text-xs text-[#166534] font-medium">
              All financial and legal trap checks passed safely.
            </p>
          ) : (
            <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
              {signals.map((sig) => (
                <div
                  key={sig.key}
                  className="flex items-center justify-between gap-2 rounded-xl bg-white border border-[#E6DDD0] px-3 py-2 text-xs"
                >
                  <span className="text-[#1C1917] leading-snug font-medium">
                    {sig.localizedLabel?.[language] || sig.label}
                  </span>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      sig.severity === "critical"
                        ? "bg-[#FEE2E2] text-[#B91C1C]"
                        : sig.severity === "warning"
                          ? "bg-[#FEF3C7] text-[#92400E]"
                          : "bg-[#F3EDE3] text-[#57534E]"
                    }`}
                  >
                    {Math.round((Number.isFinite(sig.probability) ? sig.probability : 0) * 100)}%
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
