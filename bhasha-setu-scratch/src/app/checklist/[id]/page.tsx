"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  AlertTriangle,
  CheckSquare,
  Square,
  PenLine,
  Lock,
  Camera,
  ShieldAlert,
} from "lucide-react";
import { LANGUAGES, type FormChecklistRecord } from "@/lib/types";
import { loadChecklistRecord, saveChecklistRecord } from "@/lib/firebase";
import { GhostFillViewer } from "@/components/GhostFillViewer";
import { SubmissionCenterCard } from "@/components/SubmissionCenterCard";
import { OfflineAudioPlayer } from "@/components/OfflineAudioPlayer";

export default function ChecklistDetailPage() {
  const params = useParams<{ id: string }>();
  const id = typeof params?.id === "string" ? params.id : "";

  const [record, setRecord] = useState<FormChecklistRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [checkedDocs, setCheckedDocs] = useState<Record<number, boolean>>({});

  const [generatingGhost, setGeneratingGhost] = useState(false);
  const [ghostError, setGhostError] = useState<string | null>(null);
  const [generatingAudio, setGeneratingAudio] = useState(false);

  const autoStartedRef = useRef(false);

  useEffect(() => {
    if (!id) {
      setLoading(false);
      return;
    }
    let active = true;
    void loadChecklistRecord(id)
      .then((loaded) => {
        if (!active) return;
        setRecord(loaded);
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setRecord(null);
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id]);

  const compositeSpatialGhostFill = useCallback(
    async (
      originalDataUrl: string,
      annotations: Array<{
        kind: "fill" | "trap" | "sign";
        label: string;
        text: string;
        box: [number, number, number, number];
      }>,
    ): Promise<string> => {
      return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement("canvas");
          canvas.width = img.naturalWidth || 900;
          canvas.height = img.naturalHeight || 1220;
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            reject(new Error("Canvas unavailable"));
            return;
          }
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

          for (const ann of annotations) {
            const [ymin, xmin, ymax, xmax] = ann.box;
            const x = (xmin / 1000) * canvas.width;
            const y = (ymin / 1000) * canvas.height;
            const w = Math.max(24, ((xmax - xmin) / 1000) * canvas.width);
            const h = Math.max(20, ((ymax - ymin) / 1000) * canvas.height);

            if (ann.kind === "fill") {
              ctx.fillStyle = "rgba(37, 99, 235, 0.08)";
              ctx.fillRect(x, y, w, h);
              ctx.strokeStyle = "#2563EB";
              ctx.lineWidth = Math.max(2, canvas.width * 0.0025);
              ctx.strokeRect(x, y, w, h);

              const fontSize = Math.max(14, Math.min(26, Math.round(h * 0.56)));
              ctx.font = `bold ${fontSize}px "Comic Sans MS", "Segoe Print", "Courier New", monospace`;
              ctx.fillStyle = "#1D4ED8";
              ctx.textBaseline = "middle";
              ctx.fillText(ann.text.toUpperCase(), x + 10, y + h / 2, w - 16);
            } else if (ann.kind === "trap") {
              ctx.fillStyle = "rgba(220, 38, 38, 0.16)";
              ctx.fillRect(x, y, w, h);
              ctx.strokeStyle = "#DC2626";
              ctx.lineWidth = Math.max(3, canvas.width * 0.004);
              ctx.strokeRect(x, y, w, h);

              const badgeText = `⚠ ${ann.text || "CHECK TRAP"}`;
              const bFont = Math.max(12, Math.round(canvas.width * 0.015));
              ctx.font = `bold ${bFont}px Arial, sans-serif`;
              const tw = Math.min(w, ctx.measureText(badgeText).width + 18);
              const bh = bFont + 10;
              const by = Math.max(4, y - bh - 2);
              ctx.fillStyle = "#DC2626";
              ctx.fillRect(x, by, tw, bh);
              ctx.fillStyle = "#FFFFFF";
              ctx.textBaseline = "middle";
              ctx.fillText(badgeText, x + 8, by + bh / 2, tw - 14);
            } else if (ann.kind === "sign") {
              ctx.fillStyle = "rgba(16, 185, 129, 0.12)";
              ctx.fillRect(x, y, w, h);
              ctx.strokeStyle = "#059669";
              ctx.lineWidth = Math.max(3.5, canvas.width * 0.0045);
              ctx.strokeRect(x, y, w, h);

              const badgeText = `✓ ${ann.text || "SIGN HERE"}`;
              const bFont = Math.max(13, Math.round(canvas.width * 0.016));
              ctx.font = `bold ${bFont}px Arial, sans-serif`;
              const tw = ctx.measureText(badgeText).width + 18;
              const bh = bFont + 10;
              const by = Math.max(4, y - bh - 2);
              ctx.fillStyle = "#059669";
              ctx.fillRect(x, by, tw, bh);
              ctx.fillStyle = "#FFFFFF";
              ctx.textBaseline = "middle";
              ctx.fillText(badgeText, x + 8, by + bh / 2);
            }
          }

          resolve(canvas.toDataURL("image/png"));
        };
        img.onerror = () => reject(new Error("Could not load original form image"));
        img.src = originalDataUrl;
      });
    },
    [],
  );

  const handleGenerateGhostFill = useCallback(async (target: FormChecklistRecord) => {
    if (!target.originalFrameDataUrl) return;
    setGeneratingGhost(true);
    setGhostError(null);
    try {
      const res = await fetch("/api/ghost-fill", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imageBase64: target.originalFrameDataUrl,
          mimeType: "image/jpeg",
          fields: target.fields ?? [],
          riskAlerts: target.riskAlerts ?? [],
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Ghost-Fill generation failed");
      }

      let finalImageUrl: string | null = data.ghostFillImageDataUrl ?? null;
      if (!finalImageUrl && Array.isArray(data.ghostFillAnnotations) && data.ghostFillAnnotations.length > 0) {
        finalImageUrl = await compositeSpatialGhostFill(
          target.originalFrameDataUrl,
          data.ghostFillAnnotations,
        );
      }

      if (!finalImageUrl) {
        throw new Error("No Ghost-Fill overlay returned");
      }

      setRecord((prev) => {
        if (!prev) return prev;
        const updated = { ...prev, ghostFillImageDataUrl: finalImageUrl };
        void saveChecklistRecord(updated);
        return updated;
      });
    } catch (err) {
      setGhostError(err instanceof Error ? err.message : "Could not generate Ghost-Fill guide");
    } finally {
      setGeneratingGhost(false);
    }
  }, [compositeSpatialGhostFill]);

  const handleGenerateAudio = useCallback(async (target: FormChecklistRecord) => {
    setGeneratingAudio(true);
    try {
      const res = await fetch("/api/audio-brief", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          documentTitle: target.documentTitle,
          plainSummary: target.plainSummary,
          riskAlerts: target.riskAlerts ?? [],
          requiredDocuments: target.requiredDocuments ?? [],
          nearestCenterName: target.nearestCenter?.name,
          language: target.language,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.audioBriefDataUrl) return;

      setRecord((prev) => {
        if (!prev) return prev;
        const updated = { ...prev, audioBriefDataUrl: data.audioBriefDataUrl };
        void saveChecklistRecord(updated);
        return updated;
      });
    } catch {
      // Non-blocking fallback
    } finally {
      setGeneratingAudio(false);
    }
  }, []);

  useEffect(() => {
    if (!record || autoStartedRef.current) return;
    autoStartedRef.current = true;
    if (record.originalFrameDataUrl && !record.ghostFillImageDataUrl) {
      void handleGenerateGhostFill(record);
    }
    if (!record.audioBriefDataUrl) {
      void handleGenerateAudio(record);
    }
  }, [record, handleGenerateGhostFill, handleGenerateAudio]);

  if (loading) {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-[#090D16] p-6">
        <div className="flex flex-col items-center gap-3 text-slate-300">
          <div className="h-7 w-7 animate-spin rounded-full border-2 border-orange-400 border-t-transparent" />
          <p className="text-sm font-medium">Loading your localized checklist...</p>
        </div>
      </main>
    );
  }

  if (!record) {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center bg-[#090D16] p-6 text-center space-y-4">
        <p className="text-base font-bold text-white">Checklist not found</p>
        <p className="text-xs text-slate-400 max-w-xs">
          This checklist may have been saved on another device without cloud sync enabled.
        </p>
        <Link
          href="/"
          className="rounded-2xl bg-orange-500 px-5 py-3 text-xs font-extrabold text-slate-950"
        >
          Back to Bhasha-Setu Home
        </Link>
      </main>
    );
  }

  const lang = record.language === "mr" || record.language === "hi" || record.language === "en" ? record.language : "mr";
  const riskAlerts = Array.isArray(record.riskAlerts) ? record.riskAlerts : [];
  const fields = Array.isArray(record.fields) ? record.fields : [];
  const requiredDocs = Array.isArray(record.requiredDocuments) ? record.requiredDocuments : [];

  return (
    <main className="min-h-dvh bg-[#090D16] px-4 py-5 pb-14">
      <div className="mx-auto max-w-lg space-y-5">
        <header className="flex items-center justify-between gap-2 print:hidden">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 border border-white/10 px-3.5 py-2 text-xs font-bold text-white hover:bg-slate-800"
          >
            <ArrowLeft className="h-4 w-4" />
            Home
          </Link>

          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-400/30 px-2.5 py-1 text-[10px] font-bold text-emerald-300">
            <Lock className="h-3 w-3" />
            Zero-PII Stored {record.piiRedactedCount > 0 ? `(${record.piiRedactedCount} masked)` : ""}
          </span>

          <Link
            href={`/scan?lang=${lang}`}
            className="inline-flex items-center gap-1.5 rounded-full bg-orange-500/20 border border-orange-400/35 px-3 py-2 text-xs font-bold text-orange-200"
          >
            <Camera className="h-3.5 w-3.5" />
            New Scan
          </Link>
        </header>

        <section className="rounded-3xl bg-gradient-to-br from-slate-900 to-slate-950 border border-white/10 p-5 space-y-2 shadow-xl">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="rounded-full bg-orange-500/20 px-2.5 py-0.5 text-[10px] font-bold text-orange-300">
              {LANGUAGES[lang]?.nativeName}
            </span>
            {record.riskAudit && (
              <span
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${
                  record.riskAudit.dangerLevel === "predatory_trap" ||
                  record.riskAudit.dangerLevel === "high_risk"
                    ? "bg-red-500 text-white"
                    : record.riskAudit.dangerLevel === "caution"
                      ? "bg-amber-400 text-slate-950"
                      : "bg-emerald-500 text-slate-950"
                }`}
              >
                Risk Score:{" "}
                {Number.isFinite(record.riskAudit.dangerNormalized)
                  ? Math.round(record.riskAudit.dangerNormalized)
                  : 0}
                % (conf{" "}
                {Number.isFinite(record.riskAudit.dangerConfidence)
                  ? Math.round(record.riskAudit.dangerConfidence * 100)
                  : 80}
                %)
              </span>
            )}
          </div>
          <h1 className="text-xl font-extrabold text-white leading-snug">{record.documentTitle}</h1>
          {record.plainSummary && (
            <p className="text-xs text-slate-300 leading-relaxed">{record.plainSummary}</p>
          )}
        </section>

        <GhostFillViewer
          originalImage={record.originalFrameDataUrl}
          ghostFillImage={record.ghostFillImageDataUrl}
          generating={generatingGhost}
          error={ghostError}
          language={lang}
          onGenerate={() => void handleGenerateGhostFill(record)}
        />

        {riskAlerts.length > 0 && (
          <section className="rounded-3xl bg-red-950/55 border border-red-500/45 p-4 space-y-2.5">
            <div className="flex items-center gap-2 text-red-300">
              <ShieldAlert className="h-4 w-4" />
              <h2 className="text-sm font-extrabold">
                {lang === "mr"
                  ? "सही करण्यापूर्वी हे धोके नक्की तपासा"
                  : lang === "hi"
                    ? "हस्ताक्षर से पहले ये सावधानियाँ ज़रूर जांचें"
                    : "Critical Risk Alerts (Check Before Signing)"}
              </h2>
            </div>
            <ul className="space-y-2">
              {riskAlerts.map((alert, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2 rounded-2xl bg-black/30 px-3 py-2 text-xs text-red-100 leading-relaxed"
                >
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-red-400 mt-0.5" />
                  <span>{alert}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {fields.length > 0 && (
          <section className="rounded-3xl bg-slate-900/90 border border-white/10 p-4 space-y-3">
            <div className="flex items-center gap-2">
              <PenLine className="h-4 w-4 text-orange-400" />
              <h2 className="text-sm font-extrabold text-white">
                {lang === "mr"
                  ? "कागदी फॉर्मवर अचूक काय लिहावे (Field-by-Field)"
                  : lang === "hi"
                    ? "कागज़ी फॉर्म पर सही-सही क्या लिखें (Field-by-Field)"
                    : "Exact Values to Copy onto Paper Form"}
              </h2>
            </div>

            <div className="space-y-2.5">
              {fields.map((field, idx) => (
                <div
                  key={`${field.label}-${idx}`}
                  className="rounded-2xl bg-slate-950/80 border border-white/10 p-3.5 space-y-1.5"
                >
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    {field.label}
                  </p>
                  {field.suggestedValue && (
                    <div className="rounded-xl bg-blue-950/60 border border-blue-400/30 px-3 py-2 font-mono text-sm font-bold text-blue-200 tracking-wide">
                      {field.suggestedValue}
                    </div>
                  )}
                  <p className="text-xs text-slate-200 leading-relaxed">{field.guidance}</p>
                  {field.warning && (
                    <p className="text-[11px] font-semibold text-amber-300">⚠️ {field.warning}</p>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {requiredDocs.length > 0 && (
          <section className="rounded-3xl bg-slate-900/90 border border-white/10 p-4 space-y-2.5">
            <h2 className="text-sm font-extrabold text-white">
              {lang === "mr"
                ? "सोबत न्यायची कागदपत्रे (Documents to Carry)"
                : lang === "hi"
                  ? "साथ ले जाने वाले दस्तावेज़ (Documents to Carry)"
                  : "Documents to Carry to Submission Center"}
            </h2>

            <div className="space-y-2">
              {requiredDocs.map((docItem, idx) => {
                const isChecked = Boolean(checkedDocs[idx]);
                return (
                  <button
                    key={`${docItem}-${idx}`}
                    type="button"
                    aria-pressed={isChecked}
                    onClick={() => setCheckedDocs((prev) => ({ ...prev, [idx]: !prev[idx] }))}
                    className={`w-full flex items-center gap-3 rounded-2xl border px-3.5 py-2.5 text-left text-xs transition ${
                      isChecked
                        ? "bg-emerald-950/40 border-emerald-500/40 text-emerald-200 line-through"
                        : "bg-slate-950/70 border-white/10 text-white"
                    }`}
                  >
                    {isChecked ? (
                      <CheckSquare className="h-4 w-4 shrink-0 text-emerald-400" />
                    ) : (
                      <Square className="h-4 w-4 shrink-0 text-slate-400" />
                    )}
                    <span>{docItem}</span>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        <SubmissionCenterCard
          verification={record.verification}
          fallbackCenter={record.nearestCenter}
          language={lang}
        />

        <OfflineAudioPlayer
          record={record}
          language={lang}
          generatingAudio={generatingAudio}
          onGenerateAudio={() => void handleGenerateAudio(record)}
        />

        <footer className="rounded-2xl bg-slate-900/50 border border-white/5 p-3.5 text-center text-[11px] text-slate-400 leading-relaxed">
          Disclaimer: Bhasha-Setu provides informational vernacular guidance to help citizens
          understand physical paperwork and does not replace official legal, banking, or financial
          advice. Always verify final terms before signing.
        </footer>
      </div>
    </main>
  );
}
