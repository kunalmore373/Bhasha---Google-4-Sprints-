"use client";

import { useEffect, useMemo, useRef } from "react";
import { Volume2, Mic, Sparkles, Radio, AlertCircle, RefreshCw } from "lucide-react";
import type { LanguageCode, TranscriptEntry } from "@/lib/types";
import type { LiveConnectionState } from "@/lib/liveWebRTCClient";

interface LiveCaptionsBarProps {
  entries: TranscriptEntry[];
  connectionState: LiveConnectionState;
  bargeInActive: boolean;
  language: LanguageCode;
}

export function LiveCaptionsBar({
  entries,
  connectionState,
  bargeInActive,
  language,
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
      ? 'कॅमेरा फॉर्मवर धरा आणि बोला: "मला हा फॉर्म भरायला मदत करा"'
      : language === "hi"
        ? 'कैमरा फॉर्म पर रखें और बोलें: "मुझे यह फॉर्म भरने में मदद कीजिए"'
        : 'Aim at any form and speak: "Help me fill this form and check traps"';

  return (
    <div className="w-full rounded-2xl bg-slate-950/85 backdrop-blur-md border border-white/15 px-3.5 py-2.5 shadow-xl">
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold">
          {connectionState === "speaking" ? (
            <>
              <Volume2 className="h-3.5 w-3.5 text-orange-400 animate-pulse" />
              <span className="text-orange-300">Bhasha-Setu Speaking...</span>
            </>
          ) : connectionState === "thinking" ? (
            <>
              <Sparkles className="h-3.5 w-3.5 text-sky-400 animate-spin" />
              <span className="text-sky-300">Verifying Rules / Tools...</span>
            </>
          ) : connectionState === "connected" ? (
            <>
              <Mic className="h-3.5 w-3.5 text-emerald-400" />
              <span className="text-emerald-300">Listening (Interrupt Anytime)</span>
            </>
          ) : connectionState === "connecting" || connectionState === "reconnecting" ? (
            <>
              <RefreshCw className="h-3.5 w-3.5 text-amber-400 animate-spin" />
              <span className="text-amber-300">
                {connectionState === "reconnecting"
                  ? "Reconnecting Live Stream..."
                  : "Connecting Gemini Live 1..."}
              </span>
            </>
          ) : connectionState === "error" ? (
            <>
              <AlertCircle className="h-3.5 w-3.5 text-red-400" />
              <span className="text-red-300">Voice Stream Disconnected</span>
            </>
          ) : (
            <>
              <Radio className="h-3.5 w-3.5 text-slate-400" />
              <span className="text-slate-300">Live Voice Captions</span>
            </>
          )}
        </div>

        {bargeInActive && (
          <span className="rounded-full bg-orange-500/25 border border-orange-400/50 px-2 py-0.5 text-[10px] font-bold text-orange-200">
            Barge-In Detected
          </span>
        )}
      </div>

      <div
        ref={scrollRef}
        aria-live="polite"
        className="max-h-24 overflow-y-auto space-y-1.5 text-xs leading-relaxed pr-1"
      >
        {safeEntries.length === 0 ? (
          <p className="text-slate-400 italic">{emptyHint}</p>
        ) : (
          safeEntries.slice(-6).map((item, idx) => (
            <div key={`${item.id}-${idx}`} className="flex items-start gap-2">
              <span
                className={`mt-0.5 shrink-0 rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider ${
                  item.source === "user"
                    ? "bg-sky-500/20 text-sky-300"
                    : item.source === "system"
                      ? "bg-red-500/25 text-red-200"
                      : "bg-orange-500/20 text-orange-300"
                }`}
              >
                {item.source === "user" ? "You" : item.source === "system" ? "Shield" : "Setu"}
              </span>
              <p
                className={
                  item.source === "user"
                    ? "text-sky-100"
                    : item.source === "system"
                      ? "text-red-200 font-semibold"
                      : "text-white font-medium"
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
