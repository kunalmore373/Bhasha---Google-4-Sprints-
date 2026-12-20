"use client";

import { useEffect, useState } from "react";
import { Wand2, Maximize2, X, Printer, SlidersHorizontal, RefreshCw } from "lucide-react";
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
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setZoomOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [zoomOpen]);

  const title =
    language === "mr"
      ? "कुठे काय लिहावे — व्हिज्युअल कॉपी गाईड"
      : language === "hi"
        ? "कहाँ क्या लिखें — विज़ुअल कॉपी गाइड"
        : "Visual Copy Guide (Ghost-Fill)";

  const subtitle =
    language === "mr"
      ? "निळ्या अक्षरांत उत्तरे • लाल चौकटीत धोकादायक नियम • हिरव्या चौकटीत सहीची जागा"
      : language === "hi"
        ? "नीले अक्षरों में उत्तर • लाल बॉक्स में जोखिम शर्तें • हरे बॉक्स में हस्ताक्षर"
        : "Blue ink inside boxes to copy • Red boxes on risky clauses • Green targets for signatures";

  const handlePrint = () => {
    if (typeof window !== "undefined" && typeof window.print === "function") {
      window.print();
    }
  };

  return (
    <section className="rounded-3xl bg-white border border-[#E6DDD0] p-5 shadow-sm">
      <div className="flex items-start justify-between gap-3 mb-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#C2410C] mb-1">
            Visual Form Overlay
          </p>
          <h2 className="text-lg font-bold text-[#1C1917] leading-snug">{title}</h2>
          <p className="text-xs text-[#57534E] mt-0.5">{subtitle}</p>
        </div>

        {ghostFillImage && (
          <div className="flex items-center gap-1.5 shrink-0 print:hidden">
            <button
              type="button"
              onClick={() => setZoomOpen(true)}
              aria-label="Zoom Copy Guide"
              className="rounded-xl bg-[#FAF7F2] border border-[#E6DDD0] p-2 text-[#44403C] hover:bg-[#F3EDE3]"
            >
              <Maximize2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={handlePrint}
              aria-label="Print Guide"
              className="rounded-xl bg-[#FAF7F2] border border-[#E6DDD0] p-2 text-[#44403C] hover:bg-[#F3EDE3]"
            >
              <Printer className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>

      {ghostFillImage && originalImage ? (
        <div className="space-y-3">
          <div className="relative w-full aspect-[3/4] overflow-hidden rounded-2xl border border-[#E6DDD0] bg-[#FAF7F2] select-none">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={originalImage}
              alt="Original blank paper form"
              className="absolute inset-0 h-full w-full object-contain bg-white"
            />
            <div
              className="absolute inset-0 overflow-hidden"
              style={{ clipPath: `inset(0 ${100 - sliderPos}% 0 0)` }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={ghostFillImage}
                alt="Annotated Ghost-Fill Visual Copy Guide"
                className="h-full w-full object-contain bg-white"
              />
            </div>

            <div
              className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-[#C2410C] print:hidden"
              style={{ left: `${sliderPos}%` }}
            >
              <div className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-full bg-[#C2410C] text-white shadow-md border-2 border-white">
                <SlidersHorizontal className="h-4 w-4" />
              </div>
            </div>

            <span className="pointer-events-none absolute left-3 top-3 rounded-full bg-[#C2410C] px-2.5 py-0.5 text-[10px] font-bold text-white shadow-sm">
              Copy Guide
            </span>
            <span className="pointer-events-none absolute right-3 top-3 rounded-full bg-[#1C1917]/85 px-2.5 py-0.5 text-[10px] font-bold text-white shadow-sm print:hidden">
              Original Form
            </span>

            <input
              type="range"
              min={0}
              max={100}
              value={sliderPos}
              onChange={(e) => setSliderPos(Math.min(100, Math.max(0, Number(e.target.value) || 0)))}
              aria-label="Drag to compare Blank Form and Copy Guide"
              className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0 touch-none print:hidden"
            />
          </div>

          <div className="flex items-center justify-between text-xs text-[#57534E] print:hidden">
            <span>Drag the handle to compare original paper vs. filled guide</span>
            <button
              type="button"
              onClick={onGenerate}
              disabled={generating}
              className="inline-flex items-center gap-1 font-semibold text-[#C2410C] hover:underline disabled:opacity-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              {generating ? "Updating..." : "Refresh"}
            </button>
          </div>
        </div>
      ) : ghostFillImage ? (
        <div className="overflow-hidden rounded-2xl border border-[#E6DDD0] bg-white">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={ghostFillImage}
            alt="Visual Copy Guide"
            className="w-full h-auto object-contain"
          />
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-[#D6CCC0] bg-[#FAF7F2] p-5 text-center space-y-3">
          {originalImage && (
            <div className="mx-auto max-h-56 overflow-hidden rounded-xl border border-[#E6DDD0] bg-white">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={originalImage}
                alt="Captured physical form"
                className="mx-auto max-h-56 object-contain"
              />
            </div>
          )}
          <button
            type="button"
            onClick={onGenerate}
            disabled={generating || !originalImage}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#C2410C] px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#9A3412] disabled:opacity-50"
          >
            {generating ? (
              <>
                <div className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                {language === "mr"
                  ? "व्हिज्युअल कॉपी गाईड तयार करत आहोत..."
                  : language === "hi"
                    ? "विज़ुअल कॉपी गाइड तैयार हो रहा है..."
                    : "Preparing Visual Copy Guide..."}
              </>
            ) : (
              <>
                <Wand2 className="h-4 w-4" />
                {language === "mr"
                  ? "कुठे काय लिहावे ते फॉर्मवर दाखवा"
                  : language === "hi"
                    ? "कहाँ क्या लिखें फॉर्म पर दिखाएं"
                    : "Show Where to Write on Form"}
              </>
            )}
          </button>
        </div>
      )}

      {error && (
        <p role="alert" className="mt-2.5 text-center text-xs text-[#B91C1C] font-medium">
          {error}
        </p>
      )}

      {zoomOpen && ghostFillImage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Visual Copy Guide Full View"
          className="fixed inset-0 z-50 flex flex-col bg-[#1C1917]/90 p-4 backdrop-blur-sm print:hidden"
        >
          <div className="mx-auto w-full max-w-3xl flex items-center justify-between mb-3">
            <span className="text-sm font-bold text-white">Visual Copy Guide — Full View</span>
            <button
              type="button"
              aria-label="Close full view"
              onClick={() => setZoomOpen(false)}
              className="rounded-full bg-white/15 p-2 text-white hover:bg-white/25"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <div className="mx-auto w-full max-w-3xl flex-1 overflow-auto rounded-2xl bg-white p-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={ghostFillImage} alt="Full size copy guide" className="w-full h-auto" />
          </div>
        </div>
      )}
    </section>
  );
}
