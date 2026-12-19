"use client";

import { useState } from "react";
import { ShieldAlert, ShieldCheck, Shield, ChevronDown, ChevronUp, Zap } from "lucide-react";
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
        className="w-full flex items-center justify-between gap-2 rounded-2xl bg-slate-900/80 backdrop-blur-md border border-white/15 px-3.5 py-2.5 text-left transition hover:bg-slate-900/95 active:scale-[0.99]"
      >
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-500/20 text-amber-400">
            <Shield className="h-4 w-4" />
          </div>
          <div>
            <p className="text-xs font-semibold text-white">
              {language === "mr"
                ? "ट्रॅप आणि फसवणूक सुरक्षा कवच (Trap Shield)"
                : language === "hi"
                  ? "ट्रैप और धोखाधड़ी सुरक्षा कवच (Trap Shield)"
                  : "Calibrated Trap & Scam Shield"}
            </p>
            <p className="text-[11px] text-slate-300">
              {language === "mr"
                ? "लपलेले दंड व Auto-Debit तपासण्यासाठी टॅप करा"
                : language === "hi"
                  ? "छिपे शुल्क और Auto-Debit जांचने के लिए टैप करें"
                  : "Tap to scan hidden fees, ECS auto-debit & traps"}
            </p>
          </div>
        </div>
        <span className="rounded-full bg-amber-500/20 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-amber-300">
          Scan
        </span>
      </button>
    );
  }

  if (auditing && !audit) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="w-full flex items-center gap-3 rounded-2xl bg-slate-900/85 backdrop-blur-md border border-amber-400/30 px-3.5 py-2.5"
      >
        <div className="h-4 w-4 animate-spin rounded-full border-2 border-amber-400 border-t-transparent" />
        <p className="text-xs font-medium text-amber-200">
          {language === "mr"
            ? "Decision-2 सुरक्षा तपासणी सुरू आहे (11 धोकादायक अटी)..."
            : language === "hi"
              ? "Decision-2 सुरक्षा जांच चल रही है (11 जोखिम शर्तें)..."
              : "Running 11-point calibrated Trap Shield (gemini-decision-2)..."}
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
    ? "bg-red-950/90 border-red-500/70 shadow-lg shadow-red-950/50"
    : isCaution
      ? "bg-amber-950/90 border-amber-500/60"
      : "bg-emerald-950/90 border-emerald-500/60";

  const badgeStyle = isPredatory
    ? "bg-red-500 text-white"
    : isCaution
      ? "bg-amber-500 text-slate-950"
      : "bg-emerald-500 text-slate-950";

  const statusLabel = isPredatory
    ? language === "mr"
      ? "धोका! लपलेले नियम आढळले"
      : language === "hi"
        ? "सावधान! छिपी शर्तें मिलीं"
        : "TRAP DETECTED"
    : isCaution
      ? language === "mr"
        ? "काळजीपूर्वक वाचा"
        : language === "hi"
          ? "ध्यान से जांचें"
          : "CHECK CAREFULLY"
      : language === "mr"
        ? "सुरक्षित दस्तऐवज"
        : language === "hi"
          ? "सुरक्षित दस्तावेज़"
          : "LOW RISK";

  const firstSignalLabel = signals[0]?.localizedLabel?.[language] || signals[0]?.label;

  return (
    <div className={`w-full rounded-2xl border backdrop-blur-md transition-all ${containerStyle}`}>
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded((v) => !v)}
        className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 text-left"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
              isPredatory
                ? "bg-red-500/25 text-red-300 animate-pulse"
                : isCaution
                  ? "bg-amber-500/25 text-amber-300"
                  : "bg-emerald-500/25 text-emerald-300"
            }`}
          >
            {isPredatory ? <ShieldAlert className="h-4 w-4" /> : <ShieldCheck className="h-4 w-4" />}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${badgeStyle}`}
              >
                {statusLabel} • {dangerPct}%
              </span>
              <span className="text-[10px] text-white/75 font-mono">
                conf {confPct}% • {latencyMs}ms
              </span>
            </div>
            <p className="mt-0.5 truncate text-xs font-medium text-white">
              {audit.urgentWarning ||
                (firstSignalLabel ??
                  (language === "mr"
                    ? "कोणतीही मोठी धोकादायक अट आढळली नाही"
                    : language === "hi"
                      ? "कोई बड़ी जोखिम शर्त नहीं मिली"
                      : "No predatory clauses detected on this page"))}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0 text-white/70">
          {auditing && (
            <div className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
          )}
          {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </div>
      </button>

      {expanded && (
        <div className="border-t border-white/10 px-3.5 py-2.5 space-y-2">
          <div className="flex items-center justify-between text-[10px] text-white/70">
            <span className="inline-flex items-center gap-1 font-mono">
              <Zap className="h-3 w-3 text-amber-400" />
              gemini-decision-2 • {outputTokens} output tokens
            </span>
            <button
              type="button"
              onClick={onRunAudit}
              disabled={auditing}
              className="rounded-lg bg-white/10 px-2 py-0.5 font-semibold text-white hover:bg-white/20 disabled:opacity-50"
            >
              Re-Audit
            </button>
          </div>

          {signals.length === 0 ? (
            <p className="text-xs text-emerald-200">All 9 trap checks passed below risk thresholds.</p>
          ) : (
            <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
              {signals.map((sig) => (
                <div
                  key={sig.key}
                  className="flex items-center justify-between gap-2 rounded-xl bg-black/30 px-2.5 py-1.5 text-xs"
                >
                  <span className="text-white/95 leading-snug">
                    {sig.localizedLabel?.[language] || sig.label}
                  </span>
                  <span
                    className={`shrink-0 rounded-md px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                      sig.severity === "critical"
                        ? "bg-red-500/30 text-red-200"
                        : sig.severity === "warning"
                          ? "bg-amber-500/30 text-amber-200"
                          : "bg-sky-500/30 text-sky-200"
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
