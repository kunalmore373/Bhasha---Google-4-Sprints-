"use client";

import { useEffect, useMemo, useRef } from "react";
import { Volume2, Mic, Loader2, MessageSquare, AlertCircle, RefreshCw } from "lucide-react";
import type { LanguageCode, TranscriptEntry } from "@/lib/types";
import type { LiveConnectionState } from "@/lib/liveWebRTCClient";

interface LiveCaptionsBarProps {
  entries: TranscriptEntry[];
  connectionState: LiveConnectionState;
  bargeInActive: boolean;
  language: LanguageCode;
  tall?: boolean;
}

export function LiveCaptionsBar({
  entries,
  connectionState,
  bargeInActive,
  language,
  tall = false,
}: LiveCaptionsBarProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const safeEntries = useMemo(() => (Array.isArray(entries) ? entries : []), [entries]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [safeEntries]);

  const emptyHint =
    language === "mr"
      ? 'फॉर्म दाखवा आणि बोला: "मला हा फॉर्म भरायला मदत करा"'
      : language === "hi"
        ? 'फॉर्म दिखाएं और बोलें: "मुझे यह फॉर्म भरने में मदद कीजिए"'
        : 'Point at any form and speak: "Help me fill this form and check hidden clauses"';

  return (
    <div className="w-full rounded-2xl bg-white border border-[#E6DDD0] p-3.5 shadow-sm">
      <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-[#F3EDE3]">
        <div className="flex items-center gap-2 text-xs font-semibold">
          {connectionState === "speaking" ? (
            <>
              <Volume2 className="h-4 w-4 text-[#C2410C] animate-pulse" />
              <span className="text-[#9A3412]">Bhasha-Setu is speaking</span>
            </>
          ) : connectionState === "thinking" ? (
            <>
              <Loader2 className="h-4 w-4 text-[#B45309] animate-spin" />
              <span className="text-[#92400E]">Checking rules &amp; details...</span>
            </>
          ) : connectionState === "connected" ? (
            <>
              <Mic className="h-4 w-4 text-[#166534]" />
              <span className="text-[#166534]">Listening — speak or interrupt anytime</span>
            </>
          ) : connectionState === "connecting" || connectionState === "reconnecting" ? (
            <>
              <RefreshCw className="h-4 w-4 text-[#B45309] animate-spin" />
              <span className="text-[#92400E]">
                {connectionState === "reconnecting"
                  ? "Reconnecting Live Stream..."
                  : "Connecting Gemini Live 1..."}
              </span>
            </>
          ) : connectionState === "error" ? (
            <>
              <AlertCircle className="h-4 w-4 text-[#B91C1C]" />
              <span className="text-[#B91C1C]">Voice Stream Disconnected</span>
            </>
          ) : (
            <>
              <MessageSquare className="h-4 w-4 text-[#78716C]" />
              <span className="text-[#57534E]">Live Voice Transcript</span>
            </>
          )}
        </div>

        {bargeInActive && (
          <span className="rounded-full bg-[#FFF3E6] border border-[#FDBA74] px-2.5 py-0.5 text-[10px] font-bold text-[#9A3412]">
            Interrupted cleanly
          </span>
        )}
      </div>

      <div
        ref={scrollRef}
        aria-live="polite"
        className={`${tall ? "max-h-56 min-h-[120px]" : "max-h-24"} overflow-y-auto space-y-2 text-xs leading-relaxed pr-1`}
      >
        {safeEntries.length === 0 ? (
          <p className="text-[#78716C] italic py-1">{emptyHint}</p>
        ) : (
          safeEntries.slice(-10).map((item, idx) => (
            <div key={`${item.id}-${idx}`} className="flex items-start gap-2">
              <span
                className={`mt-0.5 shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                  item.source === "user"
                    ? "bg-[#F3EDE3] text-[#44403C]"
                    : item.source === "system"
                      ? "bg-[#FEE2E2] text-[#B91C1C]"
                      : "bg-[#FFF3E6] text-[#C2410C]"
                }`}
              >
                {item.source === "user" ? "You" : item.source === "system" ? "Alert" : "Setu"}
              </span>
              <p
                className={
                  item.source === "system"
                    ? "text-[#991B1B] font-semibold"
                    : item.source === "model"
                      ? "text-[#1C1917] font-medium"
                      : "text-[#44403C]"
                }
              >
                {item.text}
              </p>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
