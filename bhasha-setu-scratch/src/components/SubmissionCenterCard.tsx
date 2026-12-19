"use client";

import { MapPin, ExternalLink, IndianRupee, CalendarClock, ShieldCheck, Globe } from "lucide-react";
import { isSafeHttpUrl } from "@/lib/apiHelpers";
import type { LanguageCode, OfficialVerification, SubmissionCenter } from "@/lib/types";

interface SubmissionCenterCardProps {
  verification?: OfficialVerification | null;
  fallbackCenter?: SubmissionCenter | null;
  language: LanguageCode;
}

export function getSafeMapsUrl(center: SubmissionCenter): string {
  if (isSafeHttpUrl(center.mapsUrl)) {
    return center.mapsUrl.trim();
  }
  const query = `${center.name || ""} ${center.address || ""}`.trim() || "Maha e-Seva Kendra";
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

export function SubmissionCenterCard({
  verification,
  fallbackCenter,
  language,
}: SubmissionCenterCardProps) {
  const centers =
    verification?.centers && verification.centers.length > 0
      ? verification.centers
      : fallbackCenter
        ? [fallbackCenter]
        : [];

  if (!verification && centers.length === 0) {
    return null;
  }

  const safeCitations = (verification?.citations ?? []).filter((cite) => isSafeHttpUrl(cite?.url));

  return (
    <section className="space-y-3">
      {verification && (
        <div className="rounded-3xl bg-emerald-950/50 border border-emerald-500/30 p-4 space-y-3">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-300">
              <ShieldCheck className="h-4 w-4" />
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                Google Search Grounded • Anti-Middleman Check
              </p>
              <h3 className="text-sm font-bold text-white">{verification.schemeOrDocName}</h3>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="rounded-2xl bg-slate-950/60 border border-white/10 p-3">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-300 mb-1">
                <IndianRupee className="h-3.5 w-3.5" />
                {language === "mr"
                  ? "अधिकृत सरकारी शुल्क"
                  : language === "hi"
                    ? "आधिकारिक सरकारी शुल्क"
                    : "Official Fee"}
              </div>
              <p className="text-xs font-bold text-white">{verification.officialFee}</p>
            </div>

            <div className="rounded-2xl bg-slate-950/60 border border-white/10 p-3">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-sky-300 mb-1">
                <CalendarClock className="h-3.5 w-3.5" />
                {language === "mr"
                  ? "मुदत / सद्यस्थिती"
                  : language === "hi"
                    ? "अंतिम तिथि / स्थिति"
                    : "Deadline / Status"}
              </div>
              <p className="text-xs font-medium text-white">{verification.deadline}</p>
            </div>
          </div>

          <p className="text-xs text-slate-200 leading-relaxed">{verification.eligibilitySummary}</p>

          <div className="rounded-2xl bg-amber-500/15 border border-amber-400/30 px-3 py-2 text-xs text-amber-100">
            💡 <strong className="text-amber-300">Anti-Middleman Tip:</strong>{" "}
            {verification.antiMiddlemanTip}
          </div>

          {safeCitations.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {safeCitations.map((cite, idx) => (
                <a
                  key={`${cite.url}-${idx}`}
                  href={cite.url.trim()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-[10px] font-medium text-emerald-200 hover:bg-white/20"
                >
                  <Globe className="h-3 w-3" />
                  <span className="max-w-[160px] truncate">{cite.title || "Official Source"}</span>
                  <ExternalLink className="h-2.5 w-2.5" />
                </a>
              ))}
            </div>
          )}
        </div>
      )}

      {centers.length > 0 && (
        <div className="rounded-3xl bg-slate-900/90 border border-white/10 p-4 space-y-2.5">
          <div className="flex items-center gap-2">
            <MapPin className="h-4 w-4 text-orange-400" />
            <h3 className="text-sm font-bold text-white">
              {language === "mr"
                ? "जवळची अधिकृत सबमिशन केंद्रे (Google Maps)"
                : language === "hi"
                  ? "नज़दीकी आधिकारिक सबमिशन केंद्र (Google Maps)"
                  : "Nearest Verified Submission Centers (Google Maps)"}
            </h3>
          </div>

          <div className="space-y-2">
            {centers.map((center, idx) => (
              <div
                key={`${center.name}-${idx}`}
                className="flex items-center justify-between gap-3 rounded-2xl bg-slate-950/75 border border-white/10 p-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="text-xs font-bold text-white truncate">{center.name}</p>
                    {center.openStatus && (
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          center.openStatus.includes("Open")
                            ? "bg-emerald-500/20 text-emerald-300"
                            : "bg-red-500/20 text-red-300"
                        }`}
                      >
                        {center.openStatus}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-400 mt-0.5 line-clamp-2">{center.address}</p>
                </div>

                <a
                  href={getSafeMapsUrl(center)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="shrink-0 inline-flex items-center gap-1 rounded-xl bg-orange-500 px-3 py-2 text-xs font-bold text-slate-950 hover:bg-orange-400"
                >
                  Maps
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
