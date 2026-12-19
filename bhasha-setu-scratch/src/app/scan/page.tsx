"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  Mic,
  MicOff,
  RefreshCw,
  FileText,
  Sparkles,
  ShieldAlert,
  Camera,
  X,
  Lock,
  CheckCircle2,
  Send,
} from "lucide-react";
import {
  LANGUAGES,
  type ChecklistField,
  type FormChecklistRecord,
  type LanguageCode,
  type RiskAuditResult,
  type TranscriptEntry,
} from "@/lib/types";
import { buildOfflineFallbackFields, DEMO_FORMS, renderDemoFormToCanvas } from "@/lib/demoForms";
import {
  BhashaSetuLiveClient,
  type LiveConnectionState,
  type LiveToolCallPayload,
} from "@/lib/liveWebRTCClient";
import { scanAndMaskPii } from "@/lib/piiGuard";
import { saveChecklistRecord } from "@/lib/firebase";
import { RiskShieldBanner } from "@/components/RiskShieldBanner";
import { LiveCaptionsBar } from "@/components/LiveCaptionsBar";

function ScanWorkspace() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const langParam = searchParams.get("lang");
  const initialLang: LanguageCode =
    langParam === "mr" || langParam === "hi" || langParam === "en" ? langParam : "mr";
  const initialDemo = searchParams.get("demo");

  const [language] = useState<LanguageCode>(initialLang);
  const [activeDemoId, setActiveDemoId] = useState<string | null>(initialDemo);
  const [demoDrawerOpen, setDemoDrawerOpen] = useState(false);

  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  const [connectionState, setConnectionState] = useState<LiveConnectionState>("idle");
  const [liveError, setLiveError] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [bargeInActive, setBargeInActive] = useState(false);
  const [transcripts, setTranscripts] = useState<TranscriptEntry[]>([]);
  const [piiWarning, setPiiWarning] = useState<string | null>(null);

  const [riskAudit, setRiskAudit] = useState<RiskAuditResult | null>(null);
  const [auditing, setAuditing] = useState(false);
  const [buildingChecklist, setBuildingChecklist] = useState(false);
  const [quickPrompt, setQuickPrompt] = useState("");
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number } | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const demoCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const liveClientRef = useRef<BhashaSetuLiveClient | null>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const lastAuditedKeyRef = useRef<string>("");
  const piiTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const bargeInTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showTemporaryPiiWarning = useCallback((types: string[]) => {
    setPiiWarning(
      `Privacy Shield masked ${types.join(", ")} — please avoid sharing full Aadhaar/PIN/OTP.`,
    );
    if (piiTimerRef.current) clearTimeout(piiTimerRef.current);
    piiTimerRef.current = setTimeout(() => setPiiWarning(null), 5000);
  }, []);

  useEffect(() => {
    if (typeof navigator !== "undefined" && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => setUserCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
        () => setUserCoords({ lat: 18.5204, lng: 73.8567 }),
        { timeout: 6000, maximumAge: 60000 },
      );
    }
  }, []);

  useEffect(() => {
    if (activeDemoId && demoCanvasRef.current) {
      renderDemoFormToCanvas(demoCanvasRef.current, activeDemoId);
      setRiskAudit(null);
      lastAuditedKeyRef.current = "";
    }
  }, [activeDemoId]);

  useEffect(() => {
    if (!demoDrawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDemoDrawerOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [demoDrawerOpen]);

  useEffect(() => {
    let cancelled = false;

    async function initCamera() {
      if (activeDemoId) {
        if (cameraStreamRef.current) {
          cameraStreamRef.current.getTracks().forEach((t) => t.stop());
          cameraStreamRef.current = null;
        }
        setCameraReady(false);
        return;
      }

      try {
        setCameraError(null);
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: "environment" },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        cameraStreamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setCameraReady(true);
      } catch {
        if (!cancelled) {
          setCameraError(
            "Rear camera unavailable — switched automatically to Demo Paperwork mode!",
          );
          setActiveDemoId("predatory-loan");
        }
      }
    }

    void initCamera();
    return () => {
      cancelled = true;
      if (cameraStreamRef.current) {
        cameraStreamRef.current.getTracks().forEach((t) => t.stop());
        cameraStreamRef.current = null;
      }
    };
  }, [activeDemoId]);

  const captureCurrentFrame = useCallback(
    (maxWidth = 1024, quality = 0.82): { dataUrl: string; canvas: HTMLCanvasElement } | null => {
      if (activeDemoId && demoCanvasRef.current) {
        const src = demoCanvasRef.current;
        const scale = Math.min(1, maxWidth / Math.max(1, src.width));
        const out = document.createElement("canvas");
        out.width = Math.round(src.width * scale);
        out.height = Math.round(src.height * scale);
        const ctx = out.getContext("2d");
        if (!ctx) return null;
        ctx.drawImage(src, 0, 0, out.width, out.height);
        return { dataUrl: out.toDataURL("image/jpeg", quality), canvas: out };
      }

      const vid = videoRef.current;
      if (vid && vid.videoWidth > 0 && vid.videoHeight > 0) {
        const scale = Math.min(1, maxWidth / vid.videoWidth);
        const out = document.createElement("canvas");
        out.width = Math.round(vid.videoWidth * scale);
        out.height = Math.round(vid.videoHeight * scale);
        const ctx = out.getContext("2d");
        if (!ctx) return null;
        ctx.drawImage(vid, 0, 0, out.width, out.height);
        return { dataUrl: out.toDataURL("image/jpeg", quality), canvas: out };
      }

      return null;
    },
    [activeDemoId],
  );

  const runTrapShieldAudit = useCallback(async () => {
    const captured = captureCurrentFrame(900, 0.78);
    if (!captured) return;

    setAuditing(true);
    try {
      const res = await fetch("/api/audit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imageBase64: captured.dataUrl,
          mimeType: "image/jpeg",
          language,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Audit failed");

      const auditResult = data as RiskAuditResult;
      setRiskAudit(auditResult);

      if (auditResult.urgentWarning) {
        setTranscripts((prev) => [
          ...prev,
          {
            id: `shield-${Date.now()}`,
            source: "system",
            text: auditResult.urgentWarning!,
            timestamp: Date.now(),
            isFinal: true,
          },
        ]);

        if (liveClientRef.current) {
          const detectedLabels = auditResult.signals
            .filter((s) => s.severity === "critical")
            .map((s) => `${s.label} (${Math.round(s.probability * 100)}%)`)
            .join(", ");
          void liveClientRef.current.sendTextTurn(
            `[TRAP SHIELD ALERT]: High-confidence risky clauses detected on this page (${detectedLabels}). Immediately warn the user calmly in 2 short sentences in their selected language before they sign!`,
          );
        }
      }
    } catch (err) {
      console.warn("Trap Shield audit error:", err);
    } finally {
      setAuditing(false);
    }
  }, [captureCurrentFrame, language]);

  const handleFinalizeChecklist = useCallback(
    async (toolOverride?: {
      document_title?: string;
      plain_summary?: string;
      risk_alerts?: string[];
      fields?: Array<{
        label: string;
        suggested_value?: string;
        guidance: string;
        warning?: string;
      }>;
      required_docs?: string[];
    }) => {
      if (buildingChecklist) return;
      setBuildingChecklist(true);

      try {
        const captured = captureCurrentFrame(1080, 0.86);
        const activeDemo = DEMO_FORMS.find((d) => d.id === activeDemoId);
        const transcriptText = transcripts
          .filter((t) => t.source !== "system")
          .map((t) => `${t.source.toUpperCase()}: ${t.text}`)
          .join("\n");

        let extracted: {
          documentTitle: string;
          centerType: string;
          plainSummary: string;
          riskAlerts: string[];
          fields: ChecklistField[];
          requiredDocuments: string[];
        } = {
          documentTitle: toolOverride?.document_title || activeDemo?.title || "Physical Paper Form",
          centerType: "Maha e-Seva Kendra or Bank Branch",
          plainSummary: toolOverride?.plain_summary || activeDemo?.subtitle || "",
          riskAlerts: toolOverride?.risk_alerts || (activeDemo ? [activeDemo.expectedTrapSummary] : []),
          fields: (toolOverride?.fields || []).map((f) => ({
            label: f.label,
            suggestedValue: f.suggested_value || "",
            guidance: f.guidance,
            ...(f.warning ? { warning: f.warning } : {}),
          })),
          requiredDocuments: toolOverride?.required_docs || [],
        };

        if (!toolOverride || extracted.fields.length === 0) {
          try {
            const checklistRes = await fetch("/api/checklist", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                imageBase64: captured?.dataUrl,
                mimeType: "image/jpeg",
                language,
                transcriptText,
                defaultUserValues: activeDemo?.defaultUserValues,
              }),
            });
            if (checklistRes.ok) {
              const parsed = await checklistRes.json();
              extracted = { ...extracted, ...parsed };
            }
          } catch {
            // Fall back cleanly to offline/demo defaults below
          }
        }

        if (extracted.fields.length === 0) {
          extracted.fields = buildOfflineFallbackFields(activeDemo, language);
        }

        const lat = userCoords?.lat ?? 18.5204;
        const lng = userCoords?.lng ?? 73.8567;

        const [verifyRes, freshAuditRes] = await Promise.allSettled([
          fetch("/api/verify", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              documentTitle: extracted.documentTitle,
              centerType: extracted.centerType,
              latitude: lat,
              longitude: lng,
              language,
            }),
          }).then((r) => (r.ok ? r.json() : null)),
          !riskAudit && captured
            ? fetch("/api/audit", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  imageBase64: captured.dataUrl,
                  mimeType: "image/jpeg",
                  language,
                }),
              }).then((r) => (r.ok ? r.json() : null))
            : Promise.resolve(riskAudit),
        ]);

        const verification = verifyRes.status === "fulfilled" ? verifyRes.value : null;
        const finalAudit =
          freshAuditRes.status === "fulfilled" && freshAuditRes.value
            ? (freshAuditRes.value as RiskAuditResult)
            : riskAudit;

        const mergedAlerts = Array.from(
          new Set([
            ...(finalAudit?.signals
              .filter((s) => s.severity !== "info")
              .map(
                (s) =>
                  `${s.localizedLabel[language]} (${Math.round(s.probability * 100)}% calibrated confidence)`,
              ) ?? []),
            ...extracted.riskAlerts,
          ]),
        );

        const id = `bs-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
        const record: FormChecklistRecord = {
          id,
          createdAt: new Date().toISOString(),
          language,
          documentTitle: extracted.documentTitle,
          plainSummary: extracted.plainSummary,
          riskAlerts: mergedAlerts,
          riskAudit: finalAudit,
          fields: extracted.fields,
          requiredDocuments:
            extracted.requiredDocuments.length > 0
              ? extracted.requiredDocuments
              : ["Aadhaar Card Copy", "PAN Card / Form 60", "2 Passport Photos"],
          verification,
          nearestCenter: verification?.centers?.[0] ?? null,
          originalFrameDataUrl: captured?.dataUrl ?? null,
          ghostFillImageDataUrl: null,
          audioBriefDataUrl: null,
          piiRedactedCount: 0,
        };

        await saveChecklistRecord(record);

        if (liveClientRef.current) {
          await liveClientRef.current.stop();
        }
        router.push(`/checklist/${id}`);
      } catch (err) {
        console.error("Checklist generation error:", err);
        setLiveError(err instanceof Error ? err.message : "Could not generate checklist");
        setBuildingChecklist(false);
      }
    },
    [activeDemoId, buildingChecklist, captureCurrentFrame, language, riskAudit, router, transcripts, userCoords],
  );

  // Keep fresh refs so long-lived WebRTC tool callbacks always see latest transcripts, riskAudit, and GPS coordinates
  const finalizeRef = useRef(handleFinalizeChecklist);
  const userCoordsRef = useRef(userCoords);
  useEffect(() => {
    finalizeRef.current = handleFinalizeChecklist;
  }, [handleFinalizeChecklist]);
  useEffect(() => {
    userCoordsRef.current = userCoords;
  }, [userCoords]);

  const startLiveSession = useCallback(async () => {
    if (!audioRef.current) return;
    setLiveError(null);

    if (liveClientRef.current) {
      await liveClientRef.current.stop();
    }

    const client = new BhashaSetuLiveClient(audioRef.current, {
      onStateChange: (state) => setConnectionState(state),
      onTranscriptUpdate: (entry) => {
        let safeText = entry.text;
        if (entry.source === "user") {
          const pii = scanAndMaskPii(entry.text);
          if (pii.hasPii) {
            safeText = pii.redactedText;
            showTemporaryPiiWarning(pii.detectedTypes);
          }
        }
        const safeEntry = { ...entry, text: safeText };
        setTranscripts((prev) => {
          const idx = prev.findIndex((p) => p.id === safeEntry.id);
          if (idx >= 0) {
            const copy = [...prev];
            copy[idx] = safeEntry;
            return copy;
          }
          return [...prev, safeEntry];
        });
      },
      onBargeIn: () => {
        setBargeInActive(true);
        if (bargeInTimerRef.current) clearTimeout(bargeInTimerRef.current);
        bargeInTimerRef.current = setTimeout(() => setBargeInActive(false), 2200);
      },
      onToolCall: async (call: LiveToolCallPayload) => {
        if (call.name === "find_submission_center") {
          const centerType = String(call.args.center_type || "Maha e-Seva Kendra");
          const docName = String(call.args.document_name || "Paper Form");
          const coords = userCoordsRef.current;
          const res = await fetch("/api/verify", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              documentTitle: docName,
              centerType,
              latitude: coords?.lat ?? 18.5204,
              longitude: coords?.lng ?? 73.8567,
              language,
            }),
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) {
            return { error: data.error || "Could not verify submission centers" };
          }
          return {
            official_fee: data.officialFee,
            anti_middleman_tip: data.antiMiddlemanTip,
            centers: data.centers ?? [],
          };
        }

        if (call.name === "generate_form_checklist") {
          void finalizeRef.current(call.args as never);
          return { status: "checklist_created", message: "Opening printable checklist and Ghost-Fill guide now." };
        }

        return { ok: true };
      },
      onError: (msg) => setLiveError(msg),
    });

    liveClientRef.current = client;
    await client.start(language);
  }, [language, showTemporaryPiiWarning]);

  useEffect(() => {
    return () => {
      if (piiTimerRef.current) clearTimeout(piiTimerRef.current);
      if (bargeInTimerRef.current) clearTimeout(bargeInTimerRef.current);
      if (liveClientRef.current) {
        void liveClientRef.current.stop();
      }
    };
  }, []);

  useEffect(() => {
    const isLive =
      connectionState === "connected" ||
      connectionState === "speaking" ||
      connectionState === "thinking";
    if (!isLive) return;

    const timer = window.setInterval(() => {
      const captured = captureCurrentFrame(640, 0.65);
      if (captured && liveClientRef.current) {
        void liveClientRef.current.sendVideoFrameFromCanvas(captured.canvas);
      }
    }, 1000);

    return () => window.clearInterval(timer);
  }, [connectionState, captureCurrentFrame]);

  useEffect(() => {
    if (!activeDemoId) return;
    if (lastAuditedKeyRef.current === activeDemoId) return;
    const t = window.setTimeout(() => {
      lastAuditedKeyRef.current = activeDemoId;
      void runTrapShieldAudit();
    }, 1200);
    return () => window.clearTimeout(t);
  }, [activeDemoId, runTrapShieldAudit]);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    liveClientRef.current?.setMuted(next);
  };

  const handleQuickPromptSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const rawText = quickPrompt.trim();
    if (!rawText || !liveClientRef.current) return;
    setQuickPrompt("");

    const pii = scanAndMaskPii(rawText);
    const safeText = pii.hasPii ? pii.redactedText : rawText;
    if (pii.hasPii) {
      showTemporaryPiiWarning(pii.detectedTypes);
    }

    setTranscripts((prev) => [
      ...prev,
      { id: `user-txt-${Date.now()}`, source: "user", text: safeText, timestamp: Date.now(), isFinal: true },
    ]);
    void liveClientRef.current.sendTextTurn(safeText);
  };

  const isConnected =
    connectionState === "connected" ||
    connectionState === "speaking" ||
    connectionState === "thinking";

  const activeDemoMeta = DEMO_FORMS.find((d) => d.id === activeDemoId);

  return (
    <main className="relative h-dvh w-full overflow-hidden bg-black text-white flex flex-col">
      <audio ref={audioRef} autoPlay playsInline className="hidden" />

      <div className="relative flex-1 overflow-hidden bg-slate-950">
        <video
          ref={videoRef}
          playsInline
          muted
          autoPlay
          className={`h-full w-full object-cover ${activeDemoId ? "hidden" : "block"}`}
        />

        <div
          className={`h-full w-full overflow-auto flex items-start justify-center bg-slate-900 p-3 pt-28 pb-72 ${
            activeDemoId ? "flex" : "hidden"
          }`}
        >
          <canvas
            ref={demoCanvasRef}
            className="w-full max-w-md rounded-xl shadow-2xl border border-white/20 bg-white"
          />
        </div>

        {!activeDemoId && cameraReady && (
          <div className="pointer-events-none absolute inset-x-8 top-28 bottom-64 rounded-3xl border border-white/20">
            <div className="absolute -top-0.5 -left-0.5 h-8 w-8 rounded-tl-3xl border-t-4 border-l-4 border-orange-400" />
            <div className="absolute -top-0.5 -right-0.5 h-8 w-8 rounded-tr-3xl border-t-4 border-r-4 border-orange-400" />
            <div className="absolute -bottom-0.5 -left-0.5 h-8 w-8 rounded-bl-3xl border-b-4 border-l-4 border-orange-400" />
            <div className="absolute -bottom-0.5 -right-0.5 h-8 w-8 rounded-br-3xl border-b-4 border-r-4 border-orange-400" />
          </div>
        )}

        <div className="absolute inset-x-0 top-0 z-20 p-3 pt-4 bg-gradient-to-b from-black/85 via-black/50 to-transparent space-y-2.5">
          <div className="mx-auto max-w-lg flex items-center justify-between gap-2">
            <Link
              href="/"
              aria-label="Back to Home"
              className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-900/80 backdrop-blur border border-white/15 text-white"
            >
              <ArrowLeft className="h-5 w-5" />
            </Link>

            <div className="flex items-center gap-2 rounded-full bg-slate-900/85 backdrop-blur border border-white/15 px-3.5 py-1.5 text-xs font-bold">
              <span
                className={`h-2.5 w-2.5 rounded-full ${
                  isConnected
                    ? "bg-emerald-400 animate-pulse"
                    : connectionState === "connecting" || connectionState === "reconnecting"
                      ? "bg-amber-400 animate-ping"
                      : connectionState === "error"
                        ? "bg-red-500"
                        : "bg-slate-400"
                }`}
              />
              <span>
                {LANGUAGES[language].nativeName} •{" "}
                {isConnected
                  ? "Gemini Live 1"
                  : connectionState === "connecting"
                    ? "Connecting..."
                    : connectionState === "reconnecting"
                      ? "Reconnecting..."
                      : "Voice Standby"}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setDemoDrawerOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full bg-orange-500/20 backdrop-blur border border-orange-400/40 px-3 py-2 text-[11px] font-bold text-orange-200 hover:bg-orange-500/30"
            >
              <FileText className="h-3.5 w-3.5" />
              {activeDemoId ? "Demo Form" : "Sample"}
            </button>
          </div>

          <div className="mx-auto max-w-lg">
            <RiskShieldBanner
              audit={riskAudit}
              auditing={auditing}
              language={language}
              onRunAudit={() => void runTrapShieldAudit()}
            />
          </div>

          {piiWarning && (
            <div
              role="alert"
              className="mx-auto max-w-lg flex items-center gap-2 rounded-2xl bg-amber-950/95 border border-amber-400/60 px-3 py-2 text-xs text-amber-100"
            >
              <Lock className="h-4 w-4 shrink-0 text-amber-300" />
              <span>{piiWarning}</span>
            </div>
          )}

          {(cameraError || liveError) && (
            <div
              role="alert"
              className="mx-auto max-w-lg flex items-center justify-between gap-2 rounded-2xl bg-red-950/90 border border-red-400/50 px-3 py-2 text-xs text-red-100"
            >
              <span>{liveError || cameraError}</span>
              <button
                type="button"
                aria-label="Dismiss error"
                onClick={() => {
                  setLiveError(null);
                  setCameraError(null);
                }}
                className="p-1 text-red-200"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>

        <div className="absolute inset-x-0 bottom-0 z-20 p-3 pb-5 bg-gradient-to-t from-black via-black/90 to-transparent">
          <div className="mx-auto max-w-lg space-y-2.5">
            {activeDemoMeta && (
              <div className="flex items-center justify-between rounded-xl bg-amber-500/15 border border-amber-400/30 px-3 py-1.5 text-[11px] text-amber-200">
                <span className="truncate font-semibold">📄 Demo: {activeDemoMeta.title}</span>
                <button
                  type="button"
                  onClick={() => setActiveDemoId(null)}
                  className="shrink-0 ml-2 inline-flex items-center gap-1 rounded-lg bg-white/10 px-2 py-0.5 font-bold text-white"
                >
                  <Camera className="h-3 w-3" /> Live Cam
                </button>
              </div>
            )}

            <LiveCaptionsBar
              entries={transcripts}
              connectionState={connectionState}
              bargeInActive={bargeInActive}
              language={language}
            />

            {isConnected && (
              <form onSubmit={handleQuickPromptSubmit} className="flex items-center gap-2">
                <input
                  type="text"
                  value={quickPrompt}
                  onChange={(e) => setQuickPrompt(e.target.value)}
                  placeholder={
                    language === "mr"
                      ? "किंवा इथे प्रश्न विचारा (उदा. PAN नाहीये तर काय चालेल?)"
                      : language === "hi"
                        ? "या यहाँ पूछें (जैसे: PAN नहीं है तो क्या चलेगा?)"
                        : "Or type a question in noisy halls..."
                  }
                  className="flex-1 rounded-xl bg-slate-900/90 border border-white/15 px-3 py-2 text-xs text-white placeholder:text-slate-400 focus:border-orange-400 focus:outline-none"
                />
                <button
                  type="submit"
                  aria-label="Send question"
                  className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-500 text-slate-950"
                >
                  <Send className="h-4 w-4" />
                </button>
              </form>
            )}

            <div className="flex items-center gap-2">
              {!isConnected ? (
                <button
                  type="button"
                  onClick={() => void startLiveSession()}
                  disabled={connectionState === "connecting"}
                  className="flex-1 flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-400 px-4 py-3.5 text-sm font-extrabold text-slate-950 shadow-lg shadow-emerald-500/25 disabled:opacity-60"
                >
                  <Mic className="h-4 w-4" />
                  {connectionState === "connecting"
                    ? "Connecting WebRTC..."
                    : connectionState === "error"
                      ? "Tap to Reconnect Voice"
                      : language === "mr"
                        ? "थेट व्हॉइस सुरू करा (Start Voice)"
                        : language === "hi"
                          ? "लाइव वॉइस शुरू करें (Start Voice)"
                          : "Start Live Voice Co-Pilot"}
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={toggleMute}
                    aria-label={muted ? "Unmute Microphone" : "Mute Microphone"}
                    className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border transition ${
                      muted
                        ? "bg-red-500/25 border-red-400 text-red-200"
                        : "bg-slate-900 border-white/15 text-white"
                    }`}
                  >
                    {muted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
                  </button>

                  <button
                    type="button"
                    onClick={() => void runTrapShieldAudit()}
                    disabled={auditing}
                    aria-label="Run Trap Shield Audit"
                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-slate-900 border border-amber-400/40 text-amber-300"
                  >
                    <ShieldAlert className="h-5 w-5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => void startLiveSession()}
                    aria-label="Reconnect Live Session"
                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-slate-900 border border-white/15 text-slate-300"
                  >
                    <RefreshCw className="h-4 w-4" />
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={() => void handleFinalizeChecklist()}
                disabled={buildingChecklist}
                className="flex-1 flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-orange-500 to-amber-500 px-4 py-3.5 text-sm font-extrabold text-slate-950 shadow-lg shadow-orange-500/25 disabled:opacity-60"
              >
                {buildingChecklist ? (
                  <>
                    <div className="h-4 w-4 animate-spin rounded-full border-2 border-slate-950 border-t-transparent" />
                    Preparing Guide...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    {language === "mr"
                      ? "घोस्ट-फिल व यादी तयार करा"
                      : language === "hi"
                        ? "घोस्ट-फिल और सूची बनाएं"
                        : "Ghost-Fill & Checklist"}
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>

      {demoDrawerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Switch Camera or Sample Indian Forms"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm p-3"
        >
          <div className="w-full max-w-lg rounded-3xl bg-slate-900 border border-white/15 p-4 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-extrabold text-white">
                  Switch Camera / Sample Indian Forms
                </h3>
                <p className="text-[11px] text-slate-400">
                  Use real printed paper OR test instantly with authentic sample forms
                </p>
              </div>
              <button
                type="button"
                aria-label="Close form switcher"
                onClick={() => setDemoDrawerOpen(false)}
                className="rounded-full bg-white/10 p-2 text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setActiveDemoId(null);
                setDemoDrawerOpen(false);
              }}
              className={`w-full flex items-center justify-between rounded-2xl border p-3 text-left ${
                !activeDemoId
                  ? "bg-emerald-500/15 border-emerald-400"
                  : "bg-slate-950/70 border-white/10"
              }`}
            >
              <div className="flex items-center gap-2.5">
                <Camera className="h-5 w-5 text-emerald-400" />
                <div>
                  <p className="text-xs font-bold text-white">Live Smartphone Rear Camera</p>
                  <p className="text-[11px] text-slate-400">Point at any real physical paper form</p>
                </div>
              </div>
              {!activeDemoId && <CheckCircle2 className="h-4 w-4 text-emerald-400" />}
            </button>

            <div className="space-y-2">
              {DEMO_FORMS.map((form) => {
                const selected = activeDemoId === form.id;
                return (
                  <button
                    key={form.id}
                    type="button"
                    onClick={() => {
                      setActiveDemoId(form.id);
                      setDemoDrawerOpen(false);
                    }}
                    className={`w-full rounded-2xl border p-3 text-left transition ${
                      selected
                        ? "bg-orange-500/15 border-orange-400"
                        : "bg-slate-950/70 border-white/10 hover:border-white/25"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-wider ${
                          form.id === "predatory-loan"
                            ? "bg-red-500/25 text-red-200"
                            : form.id === "ladki-bahin"
                              ? "bg-orange-500/25 text-orange-200"
                              : "bg-sky-500/25 text-sky-200"
                        }`}
                      >
                        {form.badge}
                      </span>
                      {selected && <CheckCircle2 className="h-4 w-4 text-orange-400" />}
                    </div>
                    <p className="text-xs font-bold text-white">{form.title}</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">{form.subtitle}</p>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

export default function ScanPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-dvh items-center justify-center bg-[#090D16] text-sm text-slate-300">
          Loading Bhasha-Setu Live Camera...
        </div>
      }
    >
      <ScanWorkspace />
    </Suspense>
  );
}
