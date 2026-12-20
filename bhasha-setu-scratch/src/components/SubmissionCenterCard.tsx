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
    <section className="space-y-4">
      {verification && (
        <div className="rounded-3xl bg-[#F4FAF6] border border-[#BBF7D0] p-5 space-y-3.5">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#DCFCE7] text-[#166534]">
              <ShieldCheck className="h-4 w-4" />
            </div>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#166534]">
                Official Rules &amp; Fair Fee Check
              </p>
              <h3 className="text-sm font-bold text-[#1C1917]">{verification.schemeOrDocName}</h3>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-2xl bg-white border border-[#DCFCE7] p-3.5">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#166534] mb-1">
                <IndianRupee className="h-3.5 w-3.5" />
                {language === "mr"
                  ? "अधिकृत सरकारी शुल्क"
                  : language === "hi"
                    ? "आधिकारिक सरकारी शुल्क"
                    : "Official Fee"}
              </div>
              <p className="text-xs font-bold text-[#1C1917]">{verification.officialFee}</p>
            </div>

            <div className="rounded-2xl bg-white border border-[#DCFCE7] p-3.5">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#44403C] mb-1">
                <CalendarClock className="h-3.5 w-3.5" />
                {language === "mr"
                  ? "मुदत / सद्यस्थिती"
                  : language === "hi"
                    ? "अंतिम तिथि / स्थिति"
                    : "Deadline / Status"}
              </div>
              <p className="text-xs font-medium text-[#1C1917]">{verification.deadline}</p>
            </div>
          </div>

          <p className="text-xs text-[#44403C] leading-relaxed">{verification.eligibilitySummary}</p>

          <div className="rounded-2xl bg-[#FFFBF0] border border-[#FDE68A] px-3.5 py-2.5 text-xs text-[#78350F]">
            <strong className="font-bold">Fair-Fee Reminder:</strong> {verification.antiMiddlemanTip}
          </div>

          {safeCitations.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-1">
              {safeCitations.map((cite, idx) => (
                <a
                  key={`${cite.url}-${idx}`}
                  href={cite.url.trim()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full bg-white border border-[#BBF7D0] px-3 py-1 text-[11px] font-semibold text-[#166534] hover:bg-[#ECFDF3]"
                >
                  <Globe className="h-3 w-3" />
                  <span className="max-w-[180px] truncate">{cite.title || "Official Source"}</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              ))}
            </div>
          )}
        </div>
      )}

      {centers.length > 0 && (
        <div className="rounded-3xl bg-white border border-[#E6DDD0] p-5 shadow-sm space-y-3">
          <div className="flex items-center gap-2">
            <MapPin className="h-4 w-4 text-[#C2410C]" />
            <h3 className="text-base font-bold text-[#1C1917]">
              {language === "mr"
                ? "जवळची अधिकृत सबमिशन केंद्रे"
                : language === "hi"
                  ? "नज़दीकी आधिकारिक सबमिशन केंद्र"
                  : "Nearest Verified Submission Centers"}
            </h3>
          </div>

          <div className="space-y-2.5">
            {centers.map((center, idx) => (
              <div
                key={`${center.name}-${idx}`}
                className="flex items-center justify-between gap-3 rounded-2xl bg-[#FAF7F2] border border-[#E6DDD0] p-3.5"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="text-xs font-bold text-[#1C1917] truncate">{center.name}</p>
                    {center.openStatus && (
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          center.openStatus.includes("Open")
                            ? "bg-[#DCFCE7] text-[#166534]"
                            : "bg-[#FEE2E2] text-[#B91C1C]"
                        }`}
                      >
                        {center.openStatus}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-[#57534E] mt-0.5 line-clamp-2">{center.address}</p>
                </div>

                <a
                  href={getSafeMapsUrl(center)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="shrink-0 inline-flex items-center gap-1 rounded-xl bg-[#1C1917] px-3.5 py-2 text-xs font-bold text-white transition hover:bg-[#C2410C]"
                >
                  Directions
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
