"use client";

import { useEffect, useRef, useState } from "react";
import { Volume2, Pause, Play, Share2, Check, WifiOff } from "lucide-react";
import type { FormChecklistRecord, LanguageCode } from "@/lib/types";
import { scanAndMaskPii } from "@/lib/piiGuard";

interface OfflineAudioPlayerProps {
  record: FormChecklistRecord;
  language: LanguageCode;
  generatingAudio: boolean;
  onGenerateAudio: () => void;
}

export function buildWhatsAppShareMessage(record: FormChecklistRecord, shareUrl: string): string {
  const alerts = Array.isArray(record.riskAlerts) ? record.riskAlerts : [];
  const requiredDocs = Array.isArray(record.requiredDocuments) ? record.requiredDocuments : [];

  const topAlert = alerts[0] ? `\n⚠️ Alert: ${alerts[0]}` : "";
  const docs = requiredDocs.slice(0, 4).join(", ") || "Standard KYC ID Proof";
  const center = record.nearestCenter?.name ? `\n📍 Center: ${record.nearestCenter.name}` : "";
  const summaryLine = record.plainSummary ? `\n📝 ${record.plainSummary}` : "";
  const linkLine = shareUrl ? `\n🔒 Zero-PII Verified Link: ${shareUrl}` : "";

  const rawMessage = `🙏 *Bhasha-Setu Family Verification Brief*\n📄 *Document:* ${record.documentTitle}${summaryLine}${topAlert}\n📂 *Docs to Carry:* ${docs}${center}${linkLine}`;
  return scanAndMaskPii(rawMessage).redactedText;
}

export function OfflineAudioPlayer({
  record,
  language,
  generatingAudio,
  onGenerateAudio,
}: OfflineAudioPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const copiedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [playing, setPlaying] = useState(false);
  const [copied, setCopied] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);

  useEffect(() => {
    const audioEl = audioRef.current;
    return () => {
      if (copiedTimerRef.current) {
        clearTimeout(copiedTimerRef.current);
      }
      if (audioEl) {
        audioEl.pause();
      }
    };
  }, []);

  useEffect(() => {
    setPlaying(false);
    setAudioError(null);
  }, [record.audioBriefDataUrl]);

  const togglePlay = () => {
    const el = audioRef.current;
    if (!el) return;
    setAudioError(null);

    if (playing) {
      el.pause();
      setPlaying(false);
    } else {
      el.play()
        .then(() => setPlaying(true))
        .catch(() => {
          setPlaying(false);
          setAudioError(
            language === "mr"
              ? "ऑडिओ प्ले करता आला नाही. पुन्हा टॅप करा."
              : language === "hi"
                ? "ऑडियो प्ले नहीं हो सका। फिर से टैप करें।"
                : "Could not play offline audio. Tap again to retry.",
          );
        });
    }
  };

  const handleFamilyWhatsAppShare = async () => {
    const shareUrl = typeof window !== "undefined" ? window.location.href : "";
    const safeMsg = buildWhatsAppShareMessage(record, shareUrl);

    // Copy to clipboard BEFORE opening WhatsApp tab so document retains focus and writeText does not reject
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(safeMsg);
        setCopied(true);
        if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
        copiedTimerRef.current = setTimeout(() => setCopied(false), 2500);
      } catch {
        // Ignore clipboard permission errors cleanly
      }
    }

    if (typeof window !== "undefined") {
      window.open(`https://wa.me/?text=${encodeURIComponent(safeMsg)}`, "_blank", "noopener,noreferrer");
    }
  };

  return (
    <section className="rounded-3xl bg-slate-900/90 border border-white/10 p-4 space-y-3 print:hidden">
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

      {record.audioBriefDataUrl ? (
        <div className="space-y-1.5">
          <div className="flex items-center gap-3 rounded-2xl bg-slate-950/80 border border-sky-400/25 p-3">
            <button
              type="button"
              onClick={togglePlay}
              aria-label={playing ? "Pause offline audio brief" : "Play offline audio brief"}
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
              onPlay={() => setPlaying(true)}
              onEnded={() => setPlaying(false)}
              onPause={() => setPlaying(false)}
              onError={() => {
                setPlaying(false);
                setAudioError(
                  language === "mr"
                    ? "ऑडिओ लोड करताना त्रुटी आली."
                    : language === "hi"
                      ? "ऑडियो लोड करने में त्रुटि हुई।"
                      : "Audio stream could not be decoded.",
                );
              }}
              className="hidden"
            />
          </div>
          {audioError && (
            <p role="alert" className="text-[11px] text-red-300 px-1">
              {audioError}
            </p>
          )}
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

      <button
        type="button"
        onClick={() => void handleFamilyWhatsAppShare()}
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
