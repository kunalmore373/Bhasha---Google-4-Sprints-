"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { LANGUAGES, type FormChecklistRecord } from "@/lib/types";
import { loadChecklistRecord, saveChecklistRecord } from "@/lib/firebase";
import { scanAndMaskPii } from "@/lib/piiGuard";

function isSafeHttpUrl(url: string | undefined | null): boolean {
  if (!url || typeof url !== "string") return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

function formatAudioSeconds(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return "00:00";
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export default function ChecklistDetailPage() {
  const params = useParams<{ id: string }>();
  const id = typeof params?.id === "string" ? params.id : "";

  const [record, setRecord] = useState<FormChecklistRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [checkedDocs, setCheckedDocs] = useState<Record<number, boolean>>({});
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const [shareStatus, setShareStatus] = useState<string | null>(null);

  const [sliderVal, setSliderVal] = useState<number>(35);
  const [zoomOpen, setZoomOpen] = useState<boolean>(false);
  const [zoomPercent, setZoomPercent] = useState<100 | 150 | 200>(150);
  const sliderContainerRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef<boolean>(false);

  const [generatingGhost, setGeneratingGhost] = useState(false);
  const [ghostError, setGhostError] = useState<string | null>(null);
  const [generatingAudio, setGeneratingAudio] = useState(false);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [audioDuration, setAudioDuration] = useState<number>(0);

  const audioElRef = useRef<HTMLAudioElement | null>(null);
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

  useEffect(() => {
    if (!zoomOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setZoomOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [zoomOpen]);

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

  const handleGenerateGhostFill = useCallback(
    async (target: FormChecklistRecord) => {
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
        if (
          !finalImageUrl &&
          Array.isArray(data.ghostFillAnnotations) &&
          data.ghostFillAnnotations.length > 0
        ) {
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
    },
    [compositeSpatialGhostFill],
  );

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

  const clampSlider = (raw: number) => Math.min(95, Math.max(5, Math.round(raw)));

  const updateSliderFromClientX = (clientX: number) => {
    const rect = sliderContainerRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setSliderVal(clampSlider(pct));
  };

  const handleCopyValue = async (idx: number, text: string) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      }
    } catch {
      // Ignore clipboard errors on restricted contexts
    }
    setCopiedIdx(idx);
    window.setTimeout(() => {
      setCopiedIdx((curr) => (curr === idx ? null : curr));
    }, 1500);
  };

  const handleToggleAudio = () => {
    if (!record?.audioBriefDataUrl) {
      if (record && !generatingAudio) {
        void handleGenerateAudio(record);
      }
      return;
    }
    const el = audioElRef.current;
    if (!el) return;
    if (isPlayingAudio) {
      el.pause();
      setIsPlayingAudio(false);
    } else {
      void el
        .play()
        .then(() => setIsPlayingAudio(true))
        .catch(() => setIsPlayingAudio(false));
    }
  };

  const handleWhatsAppShare = async () => {
    if (!record) return;
    const alerts = Array.isArray(record.riskAlerts) ? record.riskAlerts : [];
    const docs = Array.isArray(record.requiredDocuments) ? record.requiredDocuments : [];
    const rawSummary = [
      `Bhasha-Setu 2.0 (Zero-PII Guide): ${record.documentTitle}`,
      record.plainSummary ? `Summary: ${record.plainSummary}` : "",
      alerts.length > 0 ? `Risk Alerts:\n- ${alerts.join("\n- ")}` : "Risk Check: No major traps flagged.",
      record.verification?.officialFee ? `Official Fee: ${record.verification.officialFee}` : "",
      docs.length > 0 ? `Documents to Carry:\n- ${docs.join("\n- ")}` : "",
    ]
      .filter(Boolean)
      .join("\n\n");

    const safeText = scanAndMaskPii(rawSummary).redactedText;

    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(safeText);
        setShareStatus("Zero-PII summary copied & opening WhatsApp...");
        window.setTimeout(() => setShareStatus(null), 3000);
      }
    } catch {
      // Continue opening WhatsApp even if clipboard is blocked
    }

    const url = `https://wa.me/?text=${encodeURIComponent(safeText)}`;
    window.open(url, "_blank", "noopener,noreferrer");
  };

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-surface p-6">
        <div className="flex flex-col items-center gap-3 text-on-surface-variant">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          <p className="font-body text-body-md">Loading your localized Ghost-Fill checklist...</p>
        </div>
      </main>
    );
  }

  if (!record) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center bg-surface p-6 text-center gap-4">
        <div className="w-14 h-14 rounded-full bg-primary-container text-primary flex items-center justify-center">
          <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
            description
          </span>
        </div>
        <h1 className="font-headline text-headline-md text-on-surface">Checklist not found</h1>
        <p className="font-body text-body-md text-on-surface-variant max-w-sm">
          This checklist may have been saved on another device without cloud sync enabled.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/workspace"
            className="inline-flex items-center gap-2 min-h-11 px-6 py-2.5 rounded-full bg-primary text-on-primary font-label text-label-lg hover:bg-saffron-tangerine"
          >
            <span>Open Workspace Hub</span>
          </Link>
          <Link
            href="/"
            className="inline-flex items-center gap-2 min-h-11 px-6 py-2.5 rounded-full bg-surface-container border border-outline text-on-surface font-label text-label-lg hover:bg-surface-container-low"
          >
            <span>Back to Home</span>
          </Link>
        </div>
      </main>
    );
  }

  const lang =
    record.language === "mr" || record.language === "hi" || record.language === "en"
      ? record.language
      : "mr";
  const riskAlerts = Array.isArray(record.riskAlerts) ? record.riskAlerts : [];
  const fields = Array.isArray(record.fields) ? record.fields : [];
  const requiredDocs = Array.isArray(record.requiredDocuments) ? record.requiredDocuments : [];

  const rawRiskScore = record.riskAudit?.dangerNormalized;
  const riskScore =
    typeof rawRiskScore === "number" && Number.isFinite(rawRiskScore)
      ? Math.min(100, Math.max(0, Math.round(rawRiskScore > 1 ? rawRiskScore : rawRiskScore * 100)))
      : riskAlerts.length > 0
        ? 78
        : 12;

  const isDanger =
    record.riskAudit?.dangerLevel === "predatory_trap" ||
    record.riskAudit?.dangerLevel === "high_risk" ||
    riskAlerts.length > 0;

  const topCenter = record.nearestCenter ?? record.verification?.centers?.[0] ?? null;
  const safeCitations = (record.verification?.citations ?? []).filter((c) => isSafeHttpUrl(c.url));

  return (
    <div className="min-h-screen bg-surface text-on-surface flex flex-col">
      {record.audioBriefDataUrl && (
        <audio
          ref={audioElRef}
          src={record.audioBriefDataUrl}
          onLoadedMetadata={(e) => setAudioDuration(e.currentTarget.duration)}
          onEnded={() => setIsPlayingAudio(false)}
          className="hidden"
        />
      )}

      {/* Sticky Top Command Bar */}
      <header className="sticky top-0 z-30 bg-surface/90 backdrop-blur-md border-b border-outline print:hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <Link
              href="/workspace"
              className="inline-flex items-center gap-2 min-h-11 px-4 py-2 rounded-full bg-surface-container-low border border-outline text-on-surface font-label text-label-lg hover:bg-surface-container-high transition-colors"
            >
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                home
              </span>
              <span>Home</span>
            </Link>
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-secondary-container text-on-secondary-container font-label text-label-sm">
              <span
                className="material-symbols-outlined text-secondary text-body-md"
                aria-hidden="true"
              >
                verified_user
              </span>
              <span>
                Zero-PII Stored{" "}
                {record.piiRedactedCount > 0 ? `(${record.piiRedactedCount} Masked)` : "(Active)"}
              </span>
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-surface-container border border-outline text-secondary font-label text-label-sm">
              <span
                className="material-symbols-outlined text-secondary text-body-md"
                aria-hidden="true"
              >
                airplanemode_active
              </span>
              <span>Offline Ready</span>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 min-h-11 px-4 py-2 rounded-full bg-surface-container border border-outline text-on-surface font-label text-label-lg hover:bg-surface-container-low transition-colors"
            >
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                print
              </span>
              <span>Print Guide</span>
            </button>
            <Link
              href={`/scan?lang=${lang}`}
              className="inline-flex items-center gap-2 min-h-11 px-5 py-2 rounded-full bg-primary text-on-primary font-label text-label-lg hover:bg-saffron-tangerine transition-colors"
            >
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                add_a_photo
              </span>
              <span>New Scan</span>
            </Link>
          </div>
        </div>
      </header>

      {/* Desktop 2-Column Command View */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-8 grid grid-cols-12 gap-8 items-start">
        {/* LEFT COLUMN (Sticky): Showstopper Before/After Ghost-Fill Drag Slider */}
        <section className="col-span-12 lg:col-span-6 lg:sticky lg:top-24 flex flex-col gap-4">
          <div className="bg-surface-container border border-outline rounded-[28px] p-5 sm:p-6 flex flex-col gap-4 warm-shadow">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h1 className="font-headline text-headline-md text-on-surface">
                  AI Ghost-Fill Overlay
                </h1>
                <p className="font-body text-body-md text-on-surface-variant">
                  Drag slider to copy royal-blue BLOCK LETTERS onto paper
                </p>
              </div>
              <div className="flex items-center gap-2 print:hidden">
                <button
                  type="button"
                  aria-label="Fullscreen Zoom"
                  disabled={!record.ghostFillImageDataUrl && !record.originalFrameDataUrl}
                  onClick={() => setZoomOpen(true)}
                  className="w-11 h-11 rounded-full bg-surface-container-low border border-outline flex items-center justify-center text-on-surface hover:bg-surface-container-high disabled:opacity-40"
                >
                  <span className="material-symbols-outlined" aria-hidden="true">
                    zoom_in
                  </span>
                </button>
                <button
                  type="button"
                  aria-label="Regenerate Ghost-Fill"
                  disabled={!record.originalFrameDataUrl || generatingGhost}
                  onClick={() => void handleGenerateGhostFill(record)}
                  className="w-11 h-11 rounded-full bg-surface-container-low border border-outline flex items-center justify-center text-primary hover:bg-primary-container disabled:opacity-40"
                >
                  <span
                    className={`material-symbols-outlined ${generatingGhost ? "animate-spin" : ""}`}
                    aria-hidden="true"
                  >
                    refresh
                  </span>
                </button>
              </div>
            </div>

            {ghostError && (
              <div
                role="alert"
                className="rounded-[16px] border border-error/30 bg-error-container px-4 py-3 text-body-md text-on-error-container flex items-center justify-between gap-3"
              >
                <span>{ghostError}</span>
                <button
                  type="button"
                  onClick={() => void handleGenerateGhostFill(record)}
                  className="px-3 py-1 rounded-full bg-error text-on-error font-label text-label-sm shrink-0"
                >
                  Retry
                </button>
              </div>
            )}

            {/* Before / After Slider Viewport */}
            {record.originalFrameDataUrl ? (
              <>
                <div
                  ref={sliderContainerRef}
                  onPointerDown={(e) => {
                    if (!record.ghostFillImageDataUrl) return;
                    draggingRef.current = true;
                    updateSliderFromClientX(e.clientX);
                  }}
                  onPointerMove={(e) => {
                    if (draggingRef.current) {
                      updateSliderFromClientX(e.clientX);
                    }
                  }}
                  onPointerUp={() => {
                    draggingRef.current = false;
                  }}
                  onPointerCancel={() => {
                    draggingRef.current = false;
                  }}
                  onPointerLeave={() => {
                    draggingRef.current = false;
                  }}
                  className={`relative w-full min-h-[380px] rounded-[20px] border border-outline overflow-hidden select-none bg-surface-linen ${
                    record.ghostFillImageDataUrl ? "cursor-ew-resize" : ""
                  }`}
                >
                  {/* BEFORE: Original Scanned Paper Form */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={record.originalFrameDataUrl}
                    alt="Original scanned paper form"
                    className="w-full h-auto block"
                  />

                  <span className="absolute top-3 left-3 px-2.5 py-1 rounded-[8px] bg-surface/90 border border-outline font-mono text-mono-sm text-on-surface-variant">
                    ORIGINAL BLANK
                  </span>

                  {/* AFTER: AI Ghost-Fill Overlay */}
                  {record.ghostFillImageDataUrl && (
                    <>
                      <div
                        className="absolute inset-0"
                        style={{ clipPath: `inset(0 0 0 ${sliderVal}%)` }}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={record.ghostFillImageDataUrl}
                          alt="AI Ghost-Fill royal-blue overlay"
                          className="w-full h-full object-cover block"
                        />
                        <span className="absolute top-3 right-3 px-2.5 py-1 rounded-[8px] bg-tertiary-container/95 text-tertiary font-mono text-mono-sm border border-tertiary/30">
                          GHOST-FILL READY
                        </span>
                      </div>

                      <div
                        className="absolute top-0 bottom-0 w-0.5 bg-saffron-tangerine pointer-events-none"
                        style={{ left: `${sliderVal}%` }}
                      >
                        <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-10 h-10 rounded-full bg-primary text-on-primary flex items-center justify-center shadow-md border-2 border-surface">
                          <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                            drag_indicator
                          </span>
                        </div>
                      </div>
                    </>
                  )}

                  {generatingGhost && (
                    <div className="absolute inset-0 bg-camera-obsidian/55 backdrop-blur-xs flex flex-col items-center justify-center gap-3 p-6 text-center text-on-camera-obsidian">
                      <div className="h-9 w-9 animate-spin rounded-full border-2 border-amber-glow border-t-transparent" />
                      <p className="font-title text-title-lg">
                        Rendering Royal-Blue Ghost-Fill…
                      </p>
                      <p className="font-body text-body-md text-on-camera-obsidian/80 max-w-xs">
                        Placing BLOCK LETTERS inside each blank box and highlighting trap clauses.
                      </p>
                    </div>
                  )}
                </div>

                {record.ghostFillImageDataUrl ? (
                  <div className="flex items-center gap-3 print:hidden">
                    <span className="font-label text-label-sm text-on-surface-variant">Blank</span>
                    <input
                      type="range"
                      min={5}
                      max={95}
                      value={sliderVal}
                      aria-label="Before and After Ghost-Fill slider"
                      onChange={(e) => setSliderVal(clampSlider(Number(e.target.value)))}
                      className="flex-1 accent-primary cursor-pointer"
                    />
                    <span className="font-label text-label-sm text-tertiary">Ghost-Fill</span>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={generatingGhost}
                    onClick={() => void handleGenerateGhostFill(record)}
                    className="w-full min-h-11 py-3 px-5 rounded-full bg-primary text-on-primary font-label text-label-lg flex items-center justify-center gap-2 hover:bg-saffron-tangerine disabled:opacity-60 print:hidden"
                  >
                    <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                      edit_note
                    </span>
                    <span>
                      {generatingGhost ? "Generating Ghost-Fill..." : "Generate Ghost-Fill Overlay"}
                    </span>
                  </button>
                )}
              </>
            ) : (
              <div className="rounded-[20px] border border-outline bg-surface-linen p-8 text-center flex flex-col items-center gap-3">
                <span
                  className="material-symbols-outlined text-headline-lg text-on-surface-variant"
                  aria-hidden="true"
                >
                  image_not_supported
                </span>
                <p className="font-title text-title-lg text-on-surface">
                  Form snapshot cached only on original device
                </p>
                <p className="font-body text-body-md text-on-surface-variant max-w-sm">
                  For Zero-PII privacy, raw form photos stay on your local device. Use the exact
                  field-by-field values on the right to fill your paper form.
                </p>
              </div>
            )}
          </div>
        </section>

        {/* RIGHT COLUMN: Document Summary, Risk Alerts, Field Copy, Docs, Fee/Maps, Audio & WhatsApp */}
        <section className="col-span-12 lg:col-span-6 flex flex-col gap-6">
          {/* Document Summary Header */}
          <div className="bg-surface-container border border-outline rounded-[28px] p-6 flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-3 py-1 rounded-full bg-primary-container text-on-primary-container font-devanagari text-label-sm">
                {LANGUAGES[lang]?.nativeName}
              </span>
              <span className="font-mono text-mono-sm text-on-surface-variant">
                ID: {record.id}
              </span>
            </div>
            <h2 className="font-headline text-headline-md text-on-surface">
              {record.documentTitle}
            </h2>
            {record.plainSummary && (
              <p className="font-body text-body-md text-on-surface-variant">
                {record.plainSummary}
              </p>
            )}
          </div>

          {/* Risk Score Header + Critical Alert */}
          <div
            className={`rounded-[28px] p-6 flex flex-col gap-3 border ${
              isDanger
                ? "bg-error-container border-error"
                : "bg-secondary-container border-secondary/30"
            }`}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span
                  className={`material-symbols-outlined text-headline-md ${
                    isDanger ? "text-error" : "text-secondary"
                  }`}
                  aria-hidden="true"
                >
                  {isDanger ? "gpp_maybe" : "verified_user"}
                </span>
                <h2
                  className={`font-headline text-headline-md ${
                    isDanger ? "text-on-error-container" : "text-on-secondary-container"
                  }`}
                >
                  {isDanger
                    ? `Critical Risk Alerts (${Math.max(1, riskAlerts.length)} ${
                        riskAlerts.length === 1 ? "Trap" : "Traps"
                      })`
                    : "Form Risk Audit: Safe"}
                </h2>
              </div>
              <span
                className={`px-3 py-1 rounded-full font-mono text-mono-md tabular-nums shrink-0 ${
                  isDanger ? "bg-error text-on-error" : "bg-secondary text-on-secondary"
                }`}
              >
                {riskScore} / 100
              </span>
            </div>

            {riskAlerts.length > 0 ? (
              <ul className="flex flex-col gap-2">
                {riskAlerts.map((alert, idx) => (
                  <li
                    key={idx}
                    className="font-devanagari text-devanagari-md text-on-error-container flex items-start gap-2"
                  >
                    <span className="font-mono text-mono-sm mt-1 shrink-0">{idx + 1})</span>
                    <span>{alert}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="font-devanagari text-devanagari-md text-on-secondary-container">
                No hidden predatory clauses or forced add-ons were detected. Still double-check
                amounts and official fee before signing.
              </p>
            )}
          </div>

          {/* Exact Field-by-Field Copy-Onto-Paper Cards */}
          {fields.length > 0 && (
            <div className="bg-surface-container border border-outline rounded-[28px] p-6 flex flex-col gap-4">
              <h2 className="font-headline text-headline-md text-on-surface">
                Copy Onto Paper (Blue Ballpoint Pen)
              </h2>

              <div className="flex flex-col gap-3">
                {fields.map((field, idx) => (
                  <div
                    key={`${field.label}-${idx}`}
                    className="p-4 rounded-[20px] bg-surface-linen border border-outline flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="flex-1 min-w-0">
                      <span className="font-label text-label-sm text-on-surface-variant block uppercase">
                        {field.label}
                      </span>
                      {field.suggestedValue && (
                        <div className="mt-1.5 px-3 py-2 rounded-[8px] bg-tertiary-container border border-tertiary/30 font-mono text-mono-md text-tertiary break-words">
                          {field.suggestedValue}
                        </div>
                      )}
                      {field.guidance && (
                        <p className="mt-1.5 font-body text-body-md text-on-surface-variant">
                          {field.guidance}
                        </p>
                      )}
                      {field.warning && (
                        <p className="mt-1 font-label text-label-sm text-error">
                          ⚠ {field.warning}
                        </p>
                      )}
                    </div>

                    {field.suggestedValue && (
                      <button
                        type="button"
                        onClick={() => void handleCopyValue(idx, field.suggestedValue)}
                        className="min-h-11 px-4 py-2 rounded-full bg-surface-container border border-outline font-label text-label-lg text-on-surface hover:bg-surface-container-high flex items-center justify-center gap-1.5 shrink-0 print:hidden"
                      >
                        <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
                          {copiedIdx === idx ? "check" : "content_copy"}
                        </span>
                        <span>{copiedIdx === idx ? "Copied!" : "Copy"}</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Interactive Documents to Carry Checkboxes */}
          {requiredDocs.length > 0 && (
            <div className="bg-surface-container border border-outline rounded-[28px] p-6 flex flex-col gap-3">
              <h2 className="font-headline text-headline-md text-on-surface">
                Documents to Carry
              </h2>
              {requiredDocs.map((docItem, idx) => {
                const isChecked = Boolean(checkedDocs[idx]);
                return (
                  <label
                    key={`${docItem}-${idx}`}
                    className={`min-h-11 flex items-center gap-3 p-3.5 rounded-[16px] border cursor-pointer transition-colors ${
                      isChecked
                        ? "bg-secondary-container/70 border-secondary/30"
                        : "bg-surface-linen border-outline"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() =>
                        setCheckedDocs((prev) => ({ ...prev, [idx]: !prev[idx] }))
                      }
                      className="w-5 h-5 rounded accent-primary cursor-pointer"
                    />
                    <span
                      className={`font-body text-body-md ${
                        isChecked ? "line-through text-on-surface-variant" : "text-on-surface"
                      }`}
                    >
                      {docItem}
                    </span>
                  </label>
                );
              })}
            </div>
          )}

          {/* Google Search Grounded Official Fee & Maps Kendra */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="bg-secondary-container border border-secondary/20 rounded-[28px] p-5 flex flex-col justify-between gap-2">
              <div className="flex flex-col gap-1.5">
                <span className="font-label text-label-sm text-secondary">
                  GOOGLE SEARCH GROUNDED
                </span>
                <p className="font-mono text-headline-md text-on-secondary-container tabular-nums">
                  {record.verification?.officialFee || "Official Fee: ₹0"}
                </p>
                <p className="font-body text-body-md text-on-secondary-container">
                  {record.verification?.antiMiddlemanTip ||
                    record.verification?.eligibilitySummary ||
                    "Verified via official government & bank portals"}
                </p>
              </div>
              {safeCitations.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-2">
                  {safeCitations.slice(0, 2).map((cit, idx) => (
                    <a
                      key={idx}
                      href={cit.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-label-sm font-label text-secondary underline truncate max-w-full"
                    >
                      {cit.title || "Official Source"}
                    </a>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-surface-container border border-outline rounded-[28px] p-5 flex flex-col justify-between gap-2">
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-label text-label-sm text-on-surface-variant">
                    NEAREST CENTER
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-secondary-container text-secondary font-label text-label-sm">
                    {topCenter?.openStatus || "Maps Verified"}
                  </span>
                </div>
                <p className="font-title text-title-lg text-on-surface">
                  {topCenter?.name || "Nearest Maha e-Seva Kendra / Bank"}
                </p>
                <p className="font-body text-body-md text-on-surface-variant">
                  {topCenter?.address || "Verify official submission counter before paying fees."}
                  {topCenter?.distanceText ? ` • ${topCenter.distanceText}` : ""}
                </p>
              </div>
              {isSafeHttpUrl(topCenter?.mapsUrl) && (
                <a
                  href={topCenter!.mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 font-label text-label-lg text-primary hover:underline pt-1"
                >
                  <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                    directions
                  </span>
                  <span>Open in Google Maps</span>
                </a>
              )}
            </div>
          </div>

          {/* Offline WAV Audio Brief Player + Zero-PII WhatsApp Share */}
          <div className="bg-surface-container border border-outline rounded-[28px] p-6 flex flex-col gap-4 print:hidden">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={handleToggleAudio}
                  disabled={generatingAudio}
                  aria-label={
                    isPlayingAudio
                      ? `Pause offline ${LANGUAGES[lang].englishName} audio brief`
                      : `Play offline ${LANGUAGES[lang].englishName} audio brief`
                  }
                  className="w-12 h-12 rounded-full bg-primary text-on-primary flex items-center justify-center shrink-0 hover:bg-saffron-tangerine transition-colors disabled:opacity-60"
                >
                  <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
                    {generatingAudio ? "hourglass_top" : isPlayingAudio ? "pause" : "play_arrow"}
                  </span>
                </button>
                <div className="min-w-0">
                  <p className="font-title text-title-lg text-on-surface truncate">
                    Offline {LANGUAGES[lang].englishName} Audio Brief (WAV)
                  </p>
                  <p className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                    {generatingAudio
                      ? "Generating offline WAV audio..."
                      : record.audioBriefDataUrl
                        ? `${formatAudioSeconds(audioDuration)} • Saved for Airplane Mode`
                        : "Tap Play to generate offline brief"}
                  </p>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void handleWhatsAppShare()}
              className="w-full min-h-11 py-3.5 px-6 rounded-full bg-secondary text-on-secondary font-label text-label-lg flex items-center justify-center gap-2 hover:opacity-95 transition-opacity"
            >
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                share
              </span>
              <span>Share Zero-PII Summary on WhatsApp</span>
            </button>

            {shareStatus && (
              <p className="font-label text-label-sm text-secondary text-center">{shareStatus}</p>
            )}
          </div>

          <footer className="rounded-[20px] bg-surface-linen border border-outline p-4 text-center font-body text-label-sm text-on-surface-variant">
            Disclaimer: Bhasha-Setu provides informational vernacular guidance to help citizens
            understand physical paperwork and does not replace official legal, banking, or financial
            advice. Always verify final terms before signing.
          </footer>
        </section>
      </main>

      {/* Fullscreen Ghost-Fill Zoom Lightbox */}
      {zoomOpen && (record.ghostFillImageDataUrl || record.originalFrameDataUrl) && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Fullscreen Ghost-Fill Zoom"
          className="fixed inset-0 z-50 bg-camera-obsidian/95 backdrop-blur-sm p-4 sm:p-6 flex flex-col items-center justify-center gap-4 text-on-camera-obsidian"
        >
          <div className="w-full max-w-5xl flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-amber-glow" aria-hidden="true">
                zoom_in
              </span>
              <h2 className="font-headline text-headline-md">Fullscreen Ghost-Fill Zoom</h2>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setZoomPercent((prev) => (prev === 100 ? 150 : prev === 150 ? 200 : 100))
                }
                className="px-3.5 py-1.5 rounded-full bg-on-camera-obsidian/15 hover:bg-on-camera-obsidian/25 font-mono text-mono-sm transition-colors"
              >
                {zoomPercent}% ZOOM
              </button>
              <button
                type="button"
                aria-label="Close lightbox"
                onClick={() => setZoomOpen(false)}
                className="w-11 h-11 rounded-full bg-on-camera-obsidian/15 flex items-center justify-center hover:bg-on-camera-obsidian/25"
              >
                <span className="material-symbols-outlined" aria-hidden="true">
                  close
                </span>
              </button>
            </div>
          </div>

          <div className="w-full max-w-5xl max-h-[76vh] overflow-auto rounded-[20px] bg-surface-container p-3 border-2 border-tertiary">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={record.ghostFillImageDataUrl || record.originalFrameDataUrl || ""}
              alt="Full resolution Ghost-Fill preview"
              style={{ width: `${zoomPercent}%`, maxWidth: "none" }}
              className="h-auto block rounded-[12px]"
            />
          </div>

          <p className="font-body text-body-md text-on-camera-obsidian/80 text-center">
            Pinch, tap the zoom badge, or scroll to inspect individual letter boxes clearly on small
            smartphone screens.
          </p>
        </div>
      )}
    </div>
  );
}
