"use client";

import { useRef, useState } from "react";
import { Volume2, Pause, Play, Share2, Check, WifiOff } from "lucide-react";
import type { FormChecklistRecord, LanguageCode } from "@/lib/types";
import { scanAndMaskPii } from "@/lib/piiGuard";

interface OfflineAudioPlayerProps {
  record: FormChecklistRecord;
  language: LanguageCode;
  generatingAudio: boolean;
  onGenerateAudio: () => void;
}

export function OfflineAudioPlayer({
  record,
  language,
  generatingAudio,
  onGenerateAudio,
}: OfflineAudioPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [copied, setCopied] = useState(false);

  const togglePlay = () => {
    const el = audioRef.current;
    if (!el) return;
    if (playing) {
      el.pause();
      setPlaying(false);
    } else {
      void el.play().then(() => setPlaying(true));
    }
  };

  const handleFamilyWhatsAppShare = () => {
    const shareUrl = typeof window !== "undefined" ? window.location.href : "";
    const topAlert = record.riskAlerts[0] ? `\n⚠️ Alert: ${record.riskAlerts[0]}` : "";
    const docs = record.requiredDocuments.slice(0, 4).join(", ");
    const center = record.nearestCenter?.name ? `\n📍 Center: ${record.nearestCenter.name}` : "";

    const rawMessage = `🙏 *Bhasha-Setu Family Verification Brief*\n📄 *Document:* ${record.documentTitle}\n📝 ${record.plainSummary}${topAlert}\n📂 *Docs to Carry:* ${docs}${center}\n🔒 Zero-PII Verified Link: ${shareUrl}`;
    // Guarantee zero Aadhaar / PAN / CVV ever leaves via WhatsApp
    const safeMsg = scanAndMaskPii(rawMessage).redactedText;

    const waUrl = `https://wa.me/?text=${encodeURIComponent(safeMsg)}`;
    window.open(waUrl, "_blank", "noopener,noreferrer");

    if (navigator.clipboard) {
      void navigator.clipboard.writeText(safeMsg).then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2500);
      });
    }
  };

  return (
    <section className="rounded-3xl bg-slate-900/90 border border-white/10 p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-500/20 text-sky-300">
            <Volume2 className="h-4 w-4" />
          </div>
          <div>
            <p className="text-xs font-bold text-white">
              {language === "mr"
                ? "ऑफलाइन आवाज सारांश (बँकेत ऐकण्यासाठी)"
                : language === "hi"
                  ? "ऑफ़लाइन ऑडियो सारांश (बैंक में सुनने के लिए)"
                  : "Offline Vernacular Audio Brief"}
            </p>
            <p className="text-[10px] text-slate-400 inline-flex items-center gap-1">
              <WifiOff className="h-3 w-3 text-emerald-400" />
              Cached locally • Works without signal inside banks
            </p>
          </div>
        </div>
      </div>

      {record.audioBriefDataUrl ? (
        <div className="flex items-center gap-3 rounded-2xl bg-slate-950/80 border border-sky-400/25 p-3">
          <button
            type="button"
            onClick={togglePlay}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-sky-500 text-slate-950 shadow-lg hover:bg-sky-400"
          >
            {playing ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5 ml-0.5" />}
          </button>
          <div className="flex-1 min-w-0">
            <p className="text-xs font-semibold text-white truncate">{record.documentTitle}</p>
            <p className="text-[11px] text-sky-300">
              {playing ? "Playing offline WAV brief..." : "Tap to listen offline (Gemini 3.8 TTS)"}
            </p>
          </div>
          <audio
            ref={audioRef}
            src={record.audioBriefDataUrl}
            onEnded={() => setPlaying(false)}
            onPause={() => setPlaying(false)}
            className="hidden"
          />
        </div>
      ) : (
        <button
          type="button"
          onClick={onGenerateAudio}
          disabled={generatingAudio}
          className="w-full flex items-center justify-center gap-2 rounded-2xl bg-sky-500/20 border border-sky-400/35 px-4 py-2.5 text-xs font-bold text-sky-200 hover:bg-sky-500/30 disabled:opacity-50"
        >
          {generatingAudio ? (
            <>
              <div className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-sky-300 border-t-transparent" />
              Generating Marathi/Hindi Audio Brief...
            </>
          ) : (
            <>
              <Volume2 className="h-4 w-4" />
              {language === "mr"
                ? "ऑफलाइन आवाज सारांश तयार करा"
                : language === "hi"
                  ? "ऑफ़लाइन ऑडियो सारांश बनाएं"
                  : "Generate Offline Voice Brief (Gemini 3.8 TTS)"}
            </>
          )}
        </button>
      )}

      {/* Zero-PII Family WhatsApp Handoff */}
      <button
        type="button"
        onClick={handleFamilyWhatsAppShare}
        className="w-full flex items-center justify-center gap-2 rounded-2xl bg-emerald-500 px-4 py-3 text-xs font-extrabold text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400"
      >
        {copied ? <Check className="h-4 w-4" /> : <Share2 className="h-4 w-4" />}
        {language === "mr"
          ? "कुटुंबासोबत WhatsApp वर शेअर करा (Zero-PII सुरक्षित)"
          : language === "hi"
            ? "परिवार के साथ WhatsApp पर शेयर करें (Zero-PII सुरक्षित)"
            : "Share with Family on WhatsApp (Zero-PII Redacted)"}
      </button>
    </section>
  );
}
