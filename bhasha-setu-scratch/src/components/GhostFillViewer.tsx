"use client";

import { useEffect, useState } from "react";
import { Sparkles, Wand2, Maximize2, X, Printer, SlidersHorizontal } from "lucide-react";
import type { LanguageCode } from "@/lib/types";

interface GhostFillViewerProps {
  originalImage: string | null | undefined;
  ghostFillImage: string | null | undefined;
  generating: boolean;
  error: string | null;
  language: LanguageCode;
  onGenerate: () => void;
}

export function GhostFillViewer({
  originalImage,
  ghostFillImage,
  generating,
  error,
  language,
  onGenerate,
}: GhostFillViewerProps) {
  const [sliderPos, setSliderPos] = useState(72);
  const [zoomOpen, setZoomOpen] = useState(false);

  useEffect(() => {
    if (!zoomOpen) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setZoomOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [zoomOpen]);

  const title =
    language === "mr"
      ? "घोस्ट-फिल व्हिज्युअल कॉपी गाईड (कुठे काय लिहावे)"
      : language === "hi"
        ? "घोस्ट-फिल विज़ुअल कॉपी गाइड (कहाँ क्या लिखें)"
        : "Ghost-Fill Visual Copy Guide (Where to Write)";

  const subtitle =
    language === "mr"
      ? "निळ्या पेनाने अचूक बॉक्समध्ये उत्तरे, लाल बॉक्समध्ये लपलेले धोके, हिरव्या वर्तुळात सहीची जागा"
      : language === "hi"
        ? "नीले पेन से सही बॉक्स में उत्तर, लाल बॉक्स में छिपे जोखिम, हरे घेरे में हस्ताक्षर की जगह"
        : "Blue-pen BLOCK LETTERS inside exact boxes • Red hazard alerts • Green sign targets";

  const handleSliderChange = (rawValue: string) => {
    const num = Number(rawValue);
    if (!Number.isFinite(num)) return;
    setSliderPos(Math.min(100, Math.max(0, num)));
  };

  const handlePrint = () => {
    if (typeof window !== "undefined" && typeof window.print === "function") {
      window.print();
    }
  };

  return (
    <section className="rounded-3xl bg-slate-900/90 border border-orange-500/30 p-4 shadow-xl">
      <div className="flex items-start justify-between gap-3 mb-3">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-orange-500/15 border border-orange-400/30 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-orange-300 mb-1.5">
            <Sparkles className="h-3 w-3" />
            Nano Banana 3 • Visual Overlay
          </div>
          <h2 className="text-base font-bold text-white leading-snug">{title}</h2>
          <p className="text-xs text-slate-300 mt-0.5">{subtitle}</p>
        </div>
        {ghostFillImage && (
          <div className="flex items-center gap-1.5 shrink-0 print:hidden">
            <button
              type="button"
              onClick={() => setZoomOpen(true)}
              aria-label="Fullscreen Ghost-Fill"
              className="rounded-xl bg-white/10 p-2 text-white hover:bg-white/20"
            >
              <Maximize2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={handlePrint}
              aria-label="Print Guide"
              className="rounded-xl bg-white/10 p-2 text-white hover:bg-white/20"
            >
              <Printer className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>

      {ghostFillImage && originalImage ? (
        <div className="space-y-2.5">
          <div className="relative w-full aspect-[3/4] overflow-hidden rounded-2xl border border-white/15 bg-slate-950 select-none">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={originalImage}
              alt="Original blank physical form"
              className="absolute inset-0 h-full w-full object-contain bg-white"
            />
            <div
              className="absolute inset-0 overflow-hidden"
              style={{ clipPath: `inset(0 ${100 - sliderPos}% 0 0)` }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={ghostFillImage}
                alt="Ghost-Fill Visual Copy Guide"
                className="h-full w-full object-contain bg-white"
              />
            </div>

            <div
              className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-orange-400 shadow-[0_0_12px_rgba(251,146,60,0.9)] print:hidden"
              style={{ left: `${sliderPos}%` }}
            >
              <div className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-full bg-orange-500 text-white shadow-lg border-2 border-white">
                <SlidersHorizontal className="h-4 w-4" />
              </div>
            </div>

            <span className="pointer-events-none absolute left-2.5 top-2.5 rounded-full bg-orange-600/90 px-2.5 py-0.5 text-[10px] font-bold text-white shadow">
              Ghost-Fill Guide
            </span>
            <span className="pointer-events-none absolute right-2.5 top-2.5 rounded-full bg-slate-900/85 px-2.5 py-0.5 text-[10px] font-bold text-slate-200 shadow print:hidden">
              Original Blank
            </span>

            <input
              type="range"
              min={0}
              max={100}
              value={sliderPos}
              onChange={(e) => handleSliderChange(e.target.value)}
              aria-label="Slide to compare Original Form and Ghost-Fill Visual Copy Guide"
              className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0 touch-none print:hidden"
            />
          </div>

          <div className="flex items-center justify-between text-[11px] text-slate-300 print:hidden">
            <span>👈 Slide to compare Blank Form vs. Ghost-Fill</span>
            <button
              type="button"
              onClick={onGenerate}
              disabled={generating}
              className="font-semibold text-orange-300 hover:text-orange-200 disabled:opacity-50"
            >
              {generating ? "Updating..." : "Regenerate"}
            </button>
          </div>
        </div>
      ) : ghostFillImage ? (
        <div className="space-y-2.5">
          <div className="relative overflow-hidden rounded-2xl border border-white/15 bg-white">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={ghostFillImage}
              alt="Ghost-Fill Visual Copy Guide"
              className="w-full h-auto object-contain"
            />
          </div>
          {originalImage && (
            <div className="flex justify-end print:hidden">
              <button
                type="button"
                onClick={onGenerate}
                disabled={generating}
                className="text-[11px] font-semibold text-orange-300 hover:text-orange-200 disabled:opacity-50"
              >
                {generating ? "Updating..." : "Regenerate"}
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-orange-400/35 bg-slate-950/70 p-4 text-center space-y-3">
          {originalImage && (
            <div className="mx-auto max-h-48 overflow-hidden rounded-xl border border-white/10 opacity-85">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={originalImage}
                alt="Captured form preview"
                className="mx-auto max-h-48 object-contain"
              />
            </div>
          )}
          <button
            type="button"
            onClick={onGenerate}
            disabled={generating || !originalImage}
            className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-orange-500 to-amber-500 px-4 py-3 text-sm font-bold text-slate-950 shadow-lg shadow-orange-500/25 transition hover:brightness-110 disabled:opacity-50"
          >
            {generating ? (
              <>
                <div className="h-4 w-4 animate-spin rounded-full border-2 border-slate-950 border-t-transparent" />
                {language === "mr"
                  ? "Nano Banana 3 घोस्ट-फिल तयार करत आहे (~8 सेकंद)..."
                  : language === "hi"
                    ? "Nano Banana 3 घोस्ट-फिल तैयार हो रहा है (~8 सेकंड)..."
                    : "Generating Ghost-Fill Visual Copy Guide (~8s)..."}
              </>
            ) : (
              <>
                <Wand2 className="h-4 w-4" />
                {language === "mr"
                  ? "कुठे काय लिहावे दाखवा (Generate Ghost-Fill)"
                  : language === "hi"
                    ? "कहाँ क्या लिखें दिखाएं (Generate Ghost-Fill)"
                    : "Show Me Where to Write (Generate Ghost-Fill)"}
              </>
            )}
          </button>
        </div>
      )}

      {error && (
        <p role="alert" className="mt-2.5 text-center text-xs text-red-300">
          {error}
        </p>
      )}

      {zoomOpen && ghostFillImage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Ghost-Fill Copy Guide Fullscreen Preview"
          className="fixed inset-0 z-50 flex flex-col bg-black/95 p-4 print:hidden"
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-bold text-white">Ghost-Fill Copy Guide (Zoom)</span>
            <button
              type="button"
              aria-label="Close fullscreen preview"
              onClick={() => setZoomOpen(false)}
              className="rounded-full bg-white/15 p-2 text-white hover:bg-white/25"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <div className="flex-1 overflow-auto rounded-2xl bg-white p-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={ghostFillImage} alt="Zoomed Ghost-Fill guide" className="w-full h-auto" />
          </div>
        </div>
      )}
    </section>
  );
}
