"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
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

const UPLOADED_FORM_STORAGE_KEY = "bhasha_setu_uploaded_form";

function ScanWorkspace() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const langParam = searchParams.get("lang");
  const initialLang: LanguageCode =
    langParam === "mr" || langParam === "hi" || langParam === "en" ? langParam : "mr";
  const initialDemo = searchParams.get("demo");
  const isUploadParam = searchParams.get("upload") === "1";

  const [language] = useState<LanguageCode>(initialLang);
  const [activeDemoId, setActiveDemoId] = useState<string | null>(initialDemo);
  const [uploadedImageDataUrl, setUploadedImageDataUrl] = useState<string | null>(null);
  const [frameFrozen, setFrameFrozen] = useState(false);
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
  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const captionEndRef = useRef<HTMLDivElement | null>(null);
  const liveClientRef = useRef<BhashaSetuLiveClient | null>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const lastAuditedKeyRef = useRef<string>("");
  const piiTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const bargeInTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const hasStaticCanvas = Boolean(activeDemoId || uploadedImageDataUrl || frameFrozen);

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
    if (!isUploadParam) return;
    try {
      const raw = window.sessionStorage.getItem(UPLOADED_FORM_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as { dataUrl?: unknown };
      if (typeof parsed.dataUrl === "string" && parsed.dataUrl.startsWith("data:image/")) {
        setActiveDemoId(null);
        setFrameFrozen(false);
        setUploadedImageDataUrl(parsed.dataUrl);
      }
    } catch {
      // Ignore storage read errors
    }
  }, [isUploadParam]);

  useEffect(() => {
    if (activeDemoId && demoCanvasRef.current) {
      renderDemoFormToCanvas(demoCanvasRef.current, activeDemoId);
      setRiskAudit(null);
      lastAuditedKeyRef.current = "";
    }
  }, [activeDemoId]);

  useEffect(() => {
    if (!uploadedImageDataUrl || activeDemoId || !demoCanvasRef.current) return;
    let active = true;
    const canvas = demoCanvasRef.current;
    const img = new Image();
    img.onload = () => {
      if (!active) return;
      const maxWidth = 1024;
      const scale = Math.min(1, maxWidth / Math.max(1, img.width));
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      setRiskAudit(null);
      lastAuditedKeyRef.current = "";
    };
    img.src = uploadedImageDataUrl;
    return () => {
      active = false;
    };
  }, [uploadedImageDataUrl, activeDemoId]);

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
      if (activeDemoId || uploadedImageDataUrl) {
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
  }, [activeDemoId, uploadedImageDataUrl]);

  const captureCurrentFrame = useCallback(
    (maxWidth = 1024, quality = 0.82): { dataUrl: string; canvas: HTMLCanvasElement } | null => {
      if (hasStaticCanvas && demoCanvasRef.current && demoCanvasRef.current.width > 0) {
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
    [hasStaticCanvas],
  );

  const handleModalFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !file.type.startsWith("image/")) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      if (result.startsWith("data:image/")) {
        setActiveDemoId(null);
        setFrameFrozen(false);
        setUploadedImageDataUrl(result);
        setDemoDrawerOpen(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleToggleFreeze = () => {
    if (activeDemoId || uploadedImageDataUrl) return;
    if (frameFrozen) {
      setFrameFrozen(false);
      return;
    }
    const vid = videoRef.current;
    const canvas = demoCanvasRef.current;
    if (vid && canvas && vid.videoWidth > 0 && vid.videoHeight > 0) {
      canvas.width = vid.videoWidth;
      canvas.height = vid.videoHeight;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);
        setFrameFrozen(true);
      }
    }
  };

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
            nearest_centers: (data.centers || []).slice(0, 3),
            scam_warning: data.scamWarning,
          };
        }

        if (call.name === "generate_form_checklist") {
          void finalizeRef.current(
            call.args as Parameters<typeof handleFinalizeChecklist>[0],
          );
          return { status: "generating_checklist_and_ghost_fill_guide" };
        }

        return { status: "ok" };
      },
      onError: (msg) => setLiveError(msg),
    });

    liveClientRef.current = client;
    try {
      await client.start(language);
      setMuted(false);
    } catch (err) {
      setLiveError(err instanceof Error ? err.message : "Could not connect Live voice session");
    }
  }, [language, showTemporaryPiiWarning]);

  useEffect(() => {
    return () => {
      if (piiTimerRef.current) clearTimeout(piiTimerRef.current);
      if (bargeInTimerRef.current) clearTimeout(bargeInTimerRef.current);
      void liveClientRef.current?.stop();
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
    const auditKey = activeDemoId ?? (uploadedImageDataUrl ? "uploaded-form" : null);
    if (!auditKey) return;
    if (lastAuditedKeyRef.current === auditKey) return;
    const t = window.setTimeout(() => {
      lastAuditedKeyRef.current = auditKey;
      void runTrapShieldAudit();
    }, 1200);
    return () => window.clearTimeout(t);
  }, [activeDemoId, uploadedImageDataUrl, runTrapShieldAudit]);

  const recentTranscripts = useMemo(() => transcripts.slice(-10), [transcripts]);

  useEffect(() => {
    captionEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [recentTranscripts.length]);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    liveClientRef.current?.setMuted(next);
  };

  const handleQuickPromptSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const rawText = quickPrompt.trim();
    if (!rawText) return;
    if (!liveClientRef.current || !isConnected) {
      setLiveError("Tap 'Start Live Voice' first so Gemini Live can answer your question.");
      return;
    }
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

  const rawRiskScore = riskAudit?.dangerNormalized;
  const riskPercent =
    typeof rawRiskScore === "number" && Number.isFinite(rawRiskScore)
      ? Math.min(100, Math.max(0, Math.round(rawRiskScore > 1 ? rawRiskScore : rawRiskScore * 100)))
      : 0;

  const isDanger =
    riskAudit?.dangerLevel === "predatory_trap" || riskAudit?.dangerLevel === "high_risk";
  const isCaution = riskAudit?.dangerLevel === "caution";

  const riskBadgeText = auditing
    ? "AUDITING..."
    : !riskAudit
      ? "READY TO SCAN"
      : isDanger
        ? `${riskPercent}% HIGH RISK`
        : isCaution
          ? `${riskPercent}% CAUTION`
          : `${riskPercent}% SAFE`;

  const riskBadgeClass = auditing
    ? "bg-primary-container text-on-primary-container"
    : !riskAudit
      ? "bg-surface-container-low text-on-surface-variant"
      : isDanger
        ? "bg-error-container text-on-error-container"
        : isCaution
          ? "bg-primary-container text-on-primary-container"
          : "bg-secondary-container text-on-secondary-container";

  const riskBarClass = !riskAudit
    ? "bg-outline-variant"
    : isDanger
      ? "bg-error"
      : isCaution
        ? "bg-amber-glow"
        : "bg-secondary";

  const headerSubtitle =
    language === "mr"
      ? "मराठी बोलत रहा — Gemini Live कागदपत्र तपासत आहे"
      : language === "hi"
        ? "हिन्दी में बोलते रहें — Gemini Live कागज़ात जाँच रहा है"
        : "Speak naturally — Gemini Live is inspecting your form";

  const voiceStatusLabel =
    connectionState === "speaking"
      ? "AI Speaking..."
      : connectionState === "thinking"
        ? "Analyzing..."
        : muted
          ? "Mic Muted"
          : "Listening...";

  const latestCaption = useMemo(() => {
    for (let i = recentTranscripts.length - 1; i >= 0; i--) {
      const entry = recentTranscripts[i];
      if (entry.source === "model" || entry.source === "system") {
        return entry.text;
      }
    }
    if (recentTranscripts.length > 0) {
      return recentTranscripts[recentTranscripts.length - 1].text;
    }
    if (riskAudit?.urgentWarning) return riskAudit.urgentWarning;
    return language === "mr"
      ? "माइक दाबा आणि मराठीत बोला — मी या फॉर्ममधील ३६% व्याज सापळे व रिकाम्या चौकटी समजावून सांगेन."
      : language === "hi"
        ? "माइक दबाएं और हिन्दी में बोलें — मैं इस फॉर्म के छिपे जाल और खाली बॉक्स समझाऊँगा।"
        : "Tap the mic and speak — I will warn you about hidden traps and guide every blank box.";
  }, [recentTranscripts, riskAudit, language]);

  const trapSignalCount = useMemo(
    () => (riskAudit?.signals ?? []).filter((s) => s.severity !== "info").length,
    [riskAudit],
  );

  const mobileRiskPillText = auditing
    ? "SCANNING..."
    : !riskAudit
      ? "TAP TO AUDIT"
      : isDanger
        ? `${riskPercent}% RISK • ${Math.max(1, trapSignalCount)} TRAPS`
        : isCaution
          ? `${riskPercent}% CAUTION`
          : `${riskPercent}% SAFE`;

  const mobileRiskPillClass = auditing
    ? "bg-primary text-on-primary"
    : !riskAudit
      ? "bg-on-camera-obsidian/15 text-on-camera-obsidian border border-on-camera-obsidian/20"
      : isDanger
        ? "bg-error text-on-error"
        : isCaution
          ? "bg-primary text-on-primary"
          : "bg-secondary text-on-secondary";

  return (
    <div className="min-h-dvh bg-camera-obsidian text-on-camera-obsidian lg:bg-surface lg:text-on-surface flex flex-col justify-between lg:justify-start">
      <audio ref={audioRef} autoPlay playsInline className="hidden" />

      {/* =====================================================================
          1. MOBILE TOP FLOATING HUD BAR (< lg) — Exact Stitch Mobile HUD
         ===================================================================== */}
      <header className="lg:hidden flex items-center justify-between gap-2 px-4 pt-4 pb-2 z-20">
        <Link
          href="/workspace"
          aria-label="Back to Workspace Hub"
          className="w-11 h-11 rounded-full bg-on-camera-obsidian/15 backdrop-blur-md flex items-center justify-center text-on-camera-obsidian shrink-0"
        >
          <span className="material-symbols-outlined" aria-hidden="true">
            arrow_back
          </span>
        </Link>

        <button
          type="button"
          onClick={() => void runTrapShieldAudit()}
          disabled={auditing}
          className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-full shadow-sm transition-colors ${mobileRiskPillClass}`}
        >
          <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
            {isDanger ? "gpp_maybe" : "verified_user"}
          </span>
          <span className="font-mono text-mono-sm tabular-nums">{mobileRiskPillText}</span>
        </button>

        <button
          type="button"
          aria-label="Switch form or camera"
          onClick={() => setDemoDrawerOpen(true)}
          className="w-11 h-11 rounded-full bg-on-camera-obsidian/15 backdrop-blur-md flex items-center justify-center text-on-camera-obsidian shrink-0"
        >
          <span className="material-symbols-outlined" aria-hidden="true">
            swap_horiz
          </span>
        </button>
      </header>

      {/* =====================================================================
          2. DESKTOP COMPACT STUDIO TOP BAR (>= lg) — Exact Stitch Desktop Studio
         ===================================================================== */}
      <header className="hidden lg:flex sticky top-0 z-30 bg-surface/90 backdrop-blur-md border-b border-outline px-6 py-3 flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href="/workspace"
            aria-label="Back to Workspace Hub"
            className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-surface-container-low border border-outline text-on-surface hover:bg-surface-container-high shrink-0"
          >
            <span className="material-symbols-outlined" aria-hidden="true">
              arrow_back
            </span>
          </Link>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-headline text-title-lg text-on-surface">
                Live Co-Pilot Studio
              </span>
              <span
                className={`px-2.5 py-0.5 rounded-full font-mono text-mono-sm ${
                  isConnected
                    ? "bg-secondary-container text-on-secondary-container"
                    : connectionState === "connecting" || connectionState === "reconnecting"
                      ? "bg-primary-container text-on-primary-container"
                      : "bg-surface-container-low text-on-surface-variant"
                }`}
              >
                {isConnected
                  ? "1 FPS LIVE"
                  : connectionState === "connecting"
                    ? "CONNECTING..."
                    : connectionState === "reconnecting"
                      ? "RECONNECTING..."
                      : `${LANGUAGES[language].nativeName} • STANDBY`}
              </span>
            </div>
            <p className="font-devanagari text-label-sm text-on-surface-variant truncate">
              {headerSubtitle}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-secondary-container text-on-secondary-container font-label text-label-sm">
            <span
              className="material-symbols-outlined text-secondary text-body-md"
              aria-hidden="true"
            >
              shield_lock
            </span>
            <span>Zero-PII Masking Active</span>
          </span>
          <button
            type="button"
            onClick={() => setDemoDrawerOpen(true)}
            className="inline-flex items-center gap-2 min-h-11 px-4 py-2 rounded-full bg-surface-container border border-outline text-on-surface font-label text-label-lg hover:bg-surface-container-low transition-colors duration-state-change"
          >
            <span className="material-symbols-outlined text-primary text-title-lg" aria-hidden="true">
              swap_horiz
            </span>
            <span>Switch Form / Camera</span>
          </button>
        </div>
      </header>

      {/* Main Content: Mobile Full-Bleed Viewfinder (< lg) & Desktop 60/40 Split-Screen (>= lg) */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 py-2 lg:p-6 grid grid-cols-12 gap-4 lg:gap-6 items-stretch">
        {/* LEFT 60% (Desktop) / CENTER VIEWFINDER (Mobile): Single Shared Video + Canvas */}
        <section className="col-span-12 lg:col-span-7 bg-camera-obsidian lg:rounded-[28px] lg:p-6 flex flex-col justify-center lg:justify-between relative overflow-hidden">
          {/* Desktop Top Camera HUD Overlay */}
          <div className="hidden lg:flex flex-wrap items-center justify-between gap-2 z-10">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-on-camera-obsidian/10 text-on-camera-obsidian border border-on-camera-obsidian/20">
              <span
                className={`inline-block w-2.5 h-2.5 rounded-full ${
                  isConnected ? "bg-secondary animate-pulse" : "bg-saffron-tangerine"
                }`}
                aria-hidden="true"
              />
              <span className="font-mono text-mono-sm">
                {uploadedImageDataUrl
                  ? "PHOTO • UPLOADED FORM"
                  : activeDemoMeta
                    ? "DEMO • 1 FPS STREAM"
                    : frameFrozen
                      ? "CAMERA • FRAME FROZEN"
                      : "WEBCAM • 1 FPS STREAM"}
              </span>
            </div>

            <span className="px-3 py-1.5 rounded-full bg-on-camera-obsidian/10 text-on-camera-obsidian font-mono text-mono-sm truncate max-w-[260px]">
              {activeDemoMeta
                ? `DEMO: ${activeDemoMeta.title.toUpperCase()}`
                : uploadedImageDataUrl
                  ? "UPLOADED PAPER PHOTO"
                  : cameraReady
                    ? "LIVE CAMERA READY"
                    : "INITIALIZING CAMERA..."}
            </span>
          </div>

          {/* Mobile inline PII / Error toast above viewfinder */}
          {(piiWarning || cameraError || liveError) && (
            <div className="lg:hidden mb-2 space-y-1.5 z-10">
              {piiWarning && (
                <div
                  role="alert"
                  className="rounded-[16px] border border-amber-glow/50 bg-primary-container px-3 py-2 text-label-sm text-on-primary-container flex items-center gap-2"
                >
                  <span className="material-symbols-outlined text-primary text-title-lg" aria-hidden="true">
                    lock
                  </span>
                  <span>{piiWarning}</span>
                </div>
              )}
              {(cameraError || liveError) && (
                <div
                  role="alert"
                  className="rounded-[16px] border border-error/40 bg-error-container px-3 py-2 text-label-sm text-on-error-container flex items-center justify-between gap-2"
                >
                  <span>{liveError || cameraError}</span>
                  <button
                    type="button"
                    aria-label="Dismiss error"
                    onClick={() => {
                      setLiveError(null);
                      setCameraError(null);
                    }}
                    className="p-1 text-error"
                  >
                    <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                      close
                    </span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Viewfinder Frame with Real Video or Canvas Inside */}
          <div className="relative my-1 lg:my-5 mx-auto w-full max-w-xl rounded-[20px] border-2 border-saffron-tangerine bg-surface-container/5 shadow-lg overflow-hidden">
            {/* Mobile compact source strip inside viewfinder */}
            <div className="lg:hidden flex items-center justify-between gap-2 px-3 py-2 bg-surface-container text-on-surface border-b border-outline">
              <span className="font-headline text-label-lg truncate">
                {activeDemoMeta
                  ? activeDemoMeta.title
                  : uploadedImageDataUrl
                    ? "Uploaded Form Photo"
                    : "Live Paper Camera"}
              </span>
              <span className="px-2 py-0.5 rounded-full bg-secondary-container text-on-secondary-container font-mono text-mono-sm shrink-0">
                1 FPS
              </span>
            </div>

            {!frameFrozen && (
              <div
                className="laser-sweep pointer-events-none absolute inset-x-3 top-10 lg:top-2 h-0.5 bg-amber-glow/85 z-10"
                aria-hidden="true"
              />
            )}

            <video
              ref={videoRef}
              playsInline
              muted
              autoPlay
              className={`w-full max-h-[46dvh] lg:max-h-[540px] object-cover bg-camera-obsidian ${
                hasStaticCanvas ? "hidden" : "block"
              }`}
            />

            <div
              className={`w-full max-h-[46dvh] lg:max-h-[540px] overflow-auto bg-surface-container p-2 justify-center ${
                hasStaticCanvas ? "flex" : "hidden"
              }`}
            >
              <canvas
                ref={demoCanvasRef}
                className="w-full h-auto rounded-[12px] bg-white shadow-sm"
              />
            </div>
          </div>

          {/* Desktop Bottom Camera Controls */}
          <div className="hidden lg:flex flex-wrap items-center justify-between gap-3 z-10">
            <p className="font-body text-label-sm text-on-camera-obsidian/80">
              {frameFrozen
                ? "Frame frozen — run Trap Shield or generate Ghost-Fill"
                : activeDemoMeta
                  ? "Interactive authentic Indian sample form — try asking in voice or text"
                  : "Hold paper steady inside saffron frame"}
            </p>
            <div className="flex items-center gap-2">
              {!activeDemoId && !uploadedImageDataUrl ? (
                <button
                  type="button"
                  onClick={handleToggleFreeze}
                  className="min-h-11 px-4 py-2 rounded-full bg-on-camera-obsidian/15 text-on-camera-obsidian font-label text-label-sm hover:bg-on-camera-obsidian/25 transition-colors"
                >
                  {frameFrozen ? "Resume Live" : "Freeze Frame"}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setActiveDemoId(null);
                    setUploadedImageDataUrl(null);
                    setFrameFrozen(false);
                  }}
                  className="min-h-11 px-4 py-2 rounded-full bg-on-camera-obsidian/15 text-on-camera-obsidian font-label text-label-sm hover:bg-on-camera-obsidian/25 transition-colors inline-flex items-center gap-1.5"
                >
                  <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
                    videocam
                  </span>
                  <span>Use Live Camera</span>
                </button>
              )}
            </div>
          </div>
        </section>

        {/* DESKTOP RIGHT 40%: Risk Shield, Devanagari Captions, Voice Controls & CTA */}
        <section className="hidden lg:flex lg:col-span-5 flex-col gap-4">
          {/* Calibrated 11-Point Risk Shield Card */}
          <div className="bg-surface-container border border-outline rounded-[28px] p-5 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span
                  className={`material-symbols-outlined ${
                    isDanger ? "text-error" : isCaution ? "text-primary" : "text-secondary"
                  }`}
                  aria-hidden="true"
                >
                  {isDanger ? "gpp_maybe" : "verified_user"}
                </span>
                <h2 className="font-title text-title-lg text-on-surface">11-Point Risk Shield</h2>
              </div>
              <span
                className={`px-3 py-1 rounded-full font-mono text-mono-md tabular-nums ${riskBadgeClass}`}
              >
                {riskBadgeText}
              </span>
            </div>

            {/* Danger Gauge Bar */}
            <div className="w-full h-3 rounded-full bg-surface-container-low overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-surface-enter ${riskBarClass}`}
                style={{ width: `${riskAudit ? Math.max(6, riskPercent) : 0}%` }}
              />
            </div>

            <div className="flex flex-wrap gap-2">
              {riskAudit && riskAudit.signals.length > 0 ? (
                riskAudit.signals.slice(0, 4).map((sig) => (
                  <span
                    key={sig.key}
                    className={`px-2.5 py-1 rounded-full font-label text-label-sm ${
                      sig.severity === "critical"
                        ? "bg-error-container text-on-error-container"
                        : sig.severity === "warning"
                          ? "bg-primary-container text-on-primary-container"
                          : "bg-secondary-container text-on-secondary-container"
                    }`}
                  >
                    {sig.localizedLabel?.[language] || sig.label} (
                    {Math.round((Number.isFinite(sig.probability) ? sig.probability : 0) * 100)}%)
                  </span>
                ))
              ) : (
                <button
                  type="button"
                  onClick={() => void runTrapShieldAudit()}
                  disabled={auditing}
                  className="px-3 py-1 rounded-full bg-surface-container-low border border-outline text-on-surface-variant hover:text-on-surface font-label text-label-sm transition-colors"
                >
                  {auditing
                    ? "Scanning hidden clauses & penal rates..."
                    : "Tap to run 11-point Trap Shield check"}
                </button>
              )}
            </div>

            {piiWarning && (
              <div
                role="alert"
                className="rounded-[16px] border border-amber-glow/50 bg-primary-container px-3 py-2 text-label-sm text-on-primary-container flex items-center gap-2"
              >
                <span className="material-symbols-outlined text-primary text-title-lg" aria-hidden="true">
                  lock
                </span>
                <span>{piiWarning}</span>
              </div>
            )}

            {(cameraError || liveError) && (
              <div
                role="alert"
                className="rounded-[16px] border border-error/30 bg-error-container px-3 py-2 text-label-sm text-on-error-container flex items-center justify-between gap-2"
              >
                <span>{liveError || cameraError}</span>
                <button
                  type="button"
                  aria-label="Dismiss error"
                  onClick={() => {
                    setLiveError(null);
                    setCameraError(null);
                  }}
                  className="p-1 text-error hover:opacity-80"
                >
                  <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                    close
                  </span>
                </button>
              </div>
            )}
          </div>

          {/* Live Scrolling Devanagari Captions + Barge-In */}
          <div className="bg-surface-container border border-outline rounded-[28px] p-5 flex-1 flex flex-col justify-between gap-4">
            <div className="flex items-center justify-between gap-2">
              <span className="font-label text-label-sm text-on-surface-variant">
                LIVE MARATHI / HINDI TRANSCRIPT
              </span>
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-label text-label-sm ${
                  bargeInActive
                    ? "bg-primary text-on-primary"
                    : "bg-primary-container text-on-primary-container"
                }`}
              >
                <span
                  className={`material-symbols-outlined text-label-sm ${
                    bargeInActive ? "text-on-primary" : "text-primary"
                  }`}
                  aria-hidden="true"
                >
                  record_voice_over
                </span>
                <span>{bargeInActive ? "Barge-In Triggered" : "Barge-In Active"}</span>
              </span>
            </div>

            <div className="flex flex-col gap-3 max-h-72 overflow-y-auto pr-1">
              {recentTranscripts.length === 0 ? (
                <>
                  <div className="p-3.5 rounded-[16px] bg-surface-linen border border-outline">
                    <span className="font-label text-label-sm text-on-surface-variant block mb-1">
                      Sample question ({LANGUAGES[language].englishName}):
                    </span>
                    <p className="font-devanagari text-devanagari-md text-on-surface">
                      &ldquo;
                      {language === "mr"
                        ? "या कर्जाच्या कागदावर सही करणे सुरक्षित आहे का?"
                        : language === "hi"
                          ? "क्या इस फॉर्म पर हस्ताक्षर करना सुरक्षित है?"
                          : "Is it safe to sign this form or are there hidden traps?"}
                      &rdquo;
                    </p>
                  </div>
                  <div className="p-3.5 rounded-[16px] bg-primary-container/50 border border-primary/20">
                    <span className="font-label text-label-sm text-primary block mb-1">
                      Bhasha-Setu AI Guardian:
                    </span>
                    <p className="font-devanagari text-devanagari-md text-on-surface">
                      {language === "mr"
                        ? "थेट व्हॉइस सुरू करा आणि कधीही मध्ये बोलून प्रश्न विचारा — मी ३६% व्याज सापळे व रिकाम्या चौकटी समजावून सांगेन."
                        : language === "hi"
                          ? "लाइव वॉइस शुरू करें और कभी भी बीच में बोलकर पूछें — मैं छिपे हुए जाल और खाली बॉक्स समझाऊँगा।"
                          : "Start Live Voice and interrupt anytime — I will inspect hidden traps and guide every blank box."}
                    </p>
                  </div>
                </>
              ) : (
                recentTranscripts.map((entry) => {
                  const isUser = entry.source === "user";
                  const isSystem = entry.source === "system";
                  return (
                    <div
                      key={entry.id}
                      className={`p-3.5 rounded-[16px] border ${
                        isSystem
                          ? "bg-error-container border-error/30"
                          : isUser
                            ? "bg-surface-linen border-outline"
                            : "bg-primary-container/50 border-primary/20"
                      }`}
                    >
                      <span
                        className={`font-label text-label-sm block mb-1 ${
                          isSystem
                            ? "text-on-error-container"
                            : isUser
                              ? "text-on-surface-variant"
                              : "text-primary"
                        }`}
                      >
                        {isSystem
                          ? "Trap Shield Warning:"
                          : isUser
                            ? `You (${LANGUAGES[language].nativeName}):`
                            : "Bhasha-Setu AI Guardian:"}
                      </span>
                      <p
                        className={`font-devanagari ${
                          isUser ? "text-devanagari-md" : "text-devanagari-lg"
                        } ${isSystem ? "text-on-error-container" : "text-on-surface"}`}
                      >
                        {entry.text}
                      </p>
                    </div>
                  );
                })
              )}
              <div ref={captionEndRef} />
            </div>

            {/* Voice Wave & Controls */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-outline">
              {!isConnected ? (
                <button
                  type="button"
                  onClick={() => void startLiveSession()}
                  disabled={connectionState === "connecting"}
                  className="inline-flex items-center gap-2 min-h-11 px-4 py-2 rounded-full bg-secondary text-on-secondary font-label text-label-lg hover:opacity-95 transition-opacity disabled:opacity-60"
                >
                  <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                    mic
                  </span>
                  <span>
                    {connectionState === "connecting"
                      ? "Connecting..."
                      : connectionState === "error"
                        ? "Reconnect Voice"
                        : "Start Live Voice"}
                  </span>
                </button>
              ) : (
                <div
                  className="flex items-center gap-1.5 h-10 px-3.5 rounded-full bg-surface-container-low border border-outline"
                  aria-label="Voice waveform active"
                >
                  <span className="wave-bar w-1 h-5 rounded-full bg-primary" />
                  <span className="wave-bar w-1 h-6 rounded-full bg-saffron-tangerine" />
                  <span className="wave-bar w-1 h-7 rounded-full bg-primary" />
                  <span className="wave-bar w-1 h-5 rounded-full bg-amber-glow" />
                  <span className="wave-bar w-1 h-4 rounded-full bg-primary" />
                  <span className="ml-2 font-label text-label-sm text-on-surface">
                    {voiceStatusLabel}
                  </span>
                </div>
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={toggleMute}
                  disabled={!isConnected}
                  aria-label={muted ? "Unmute microphone" : "Mute microphone"}
                  className={`w-11 h-11 rounded-full border flex items-center justify-center transition-colors disabled:opacity-50 ${
                    muted
                      ? "bg-error-container border-error text-error"
                      : "bg-surface-container-low border-outline text-on-surface hover:bg-surface-container-high"
                  }`}
                >
                  <span className="material-symbols-outlined" aria-hidden="true">
                    {muted ? "mic_off" : "mic"}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => void runTrapShieldAudit()}
                  disabled={auditing}
                  aria-label="Re-run 11-point audit"
                  className="w-11 h-11 rounded-full bg-surface-container-low border border-outline flex items-center justify-center text-on-surface hover:bg-surface-container-high disabled:opacity-50"
                >
                  <span className="material-symbols-outlined" aria-hidden="true">
                    fact_check
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => void startLiveSession()}
                  aria-label="Reconnect live stream"
                  className="w-11 h-11 rounded-full bg-surface-container-low border border-outline flex items-center justify-center text-on-surface hover:bg-surface-container-high"
                >
                  <span className="material-symbols-outlined" aria-hidden="true">
                    refresh
                  </span>
                </button>
              </div>
            </div>
          </div>

          {/* Noisy-Hall Quick Question Input + Primary CTA */}
          <div className="bg-surface-container border border-outline rounded-[28px] p-4 flex flex-col gap-3">
            <form onSubmit={handleQuickPromptSubmit} className="flex items-center gap-2">
              <input
                type="text"
                value={quickPrompt}
                onChange={(e) => setQuickPrompt(e.target.value)}
                placeholder={
                  language === "mr"
                    ? "गोंगाटात प्रश्न टाइप करा (उदा. PAN नाहीये तर काय चालेल?)"
                    : language === "hi"
                      ? "शोर में यहाँ टाइप करें (जैसे: PAN नहीं है तो क्या चलेगा?)"
                      : "Noisy hall? Type question in Marathi/Hinglish..."
                }
                aria-label="Ask a question in noisy hall"
                className="flex-1 min-h-11 rounded-full border border-outline bg-surface px-4 font-body text-body-md text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none"
              />
              <button
                type="submit"
                aria-label="Send question"
                className="w-11 h-11 rounded-full bg-surface-container-low border border-outline text-primary flex items-center justify-center hover:bg-primary-container shrink-0"
              >
                <span className="material-symbols-outlined" aria-hidden="true">
                  send
                </span>
              </button>
            </form>

            <button
              type="button"
              onClick={() => void handleFinalizeChecklist()}
              disabled={buildingChecklist}
              className="w-full min-h-11 py-3.5 px-6 rounded-full bg-primary text-on-primary font-label text-label-lg flex items-center justify-center gap-2 hover:bg-saffron-tangerine transition-colors duration-state-change shadow-sm disabled:opacity-60"
            >
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                {buildingChecklist ? "hourglass_top" : "edit_document"}
              </span>
              <span>
                {buildingChecklist
                  ? "Generating Ghost-Fill & Checklist..."
                  : "Generate Ghost-Fill & Checklist"}
              </span>
            </button>
          </div>
        </section>
      </main>

      {/* =====================================================================
          3. MOBILE BOTTOM FROSTED GLASS DEVANAGARI & ACTION HUD (< lg)
         ===================================================================== */}
      <footer className="lg:hidden px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-2 z-20">
        <div className="bg-surface/95 backdrop-blur-md text-on-surface rounded-[28px] p-4 flex flex-col gap-3 border border-outline shadow-lg">
          <div className="flex items-center justify-between gap-2">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-label text-label-sm ${
                bargeInActive
                  ? "bg-primary text-on-primary"
                  : "bg-primary-container text-on-primary-container"
              }`}
            >
              {bargeInActive
                ? "Barge-In Triggered"
                : isConnected
                  ? "Barge-In Active"
                  : connectionState === "connecting"
                    ? "Connecting Voice..."
                    : "Voice Ready"}
            </span>
            <span className="font-label text-label-sm text-secondary">Zero-PII Masked</span>
          </div>

          <p className="font-devanagari text-devanagari-md text-on-surface line-clamp-3">
            {latestCaption}
          </p>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (!isConnected) {
                  void startLiveSession();
                } else {
                  toggleMute();
                }
              }}
              aria-label={
                !isConnected
                  ? "Start live voice"
                  : muted
                    ? "Unmute microphone"
                    : "Mute microphone"
              }
              className={`w-11 h-11 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
                !isConnected
                  ? "bg-secondary-container border-secondary text-secondary"
                  : muted
                    ? "bg-error-container border-error text-error"
                    : "bg-primary-container border-primary text-primary"
              }`}
            >
              <span className="material-symbols-outlined" aria-hidden="true">
                {!isConnected ? "mic" : muted ? "mic_off" : "graphic_eq"}
              </span>
            </button>
            <button
              type="button"
              onClick={() => void handleFinalizeChecklist()}
              disabled={buildingChecklist}
              className="flex-1 min-h-11 py-3 px-4 rounded-full bg-primary text-on-primary font-label text-label-lg flex items-center justify-center gap-2 hover:bg-saffron-tangerine transition-colors disabled:opacity-60"
            >
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                {buildingChecklist ? "hourglass_top" : "edit_document"}
              </span>
              <span>{buildingChecklist ? "Generating..." : "Generate Ghost-Fill"}</span>
            </button>
          </div>
        </div>
      </footer>

      {/* Warm Stitch Form / Camera Switcher Modal */}
      {demoDrawerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Switch Input Source or Demo"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-camera-obsidian/65 backdrop-blur-sm p-4"
        >
          <div className="w-full max-w-lg rounded-[28px] bg-surface-container border border-outline p-6 flex flex-col gap-5 shadow-xl text-on-surface">
            <div className="flex items-center justify-between border-b border-outline pb-4 gap-3">
              <div>
                <h3 className="font-headline text-headline-md text-on-surface">
                  Switch Input Source or Demo
                </h3>
                <p className="font-body text-body-md text-on-surface-variant">
                  Choose live camera, photo upload, or instant sample
                </p>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setDemoDrawerOpen(false)}
                className="w-11 h-11 rounded-full bg-surface-container-low border border-outline flex items-center justify-center text-on-surface hover:bg-surface-container-high shrink-0"
              >
                <span className="material-symbols-outlined" aria-hidden="true">
                  close
                </span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  setActiveDemoId(null);
                  setUploadedImageDataUrl(null);
                  setFrameFrozen(false);
                  setDemoDrawerOpen(false);
                }}
                className={`min-h-11 p-4 rounded-[20px] flex flex-col items-start gap-2 transition-colors ${
                  !hasStaticCanvas
                    ? "border-2 border-primary bg-primary-container/50"
                    : "border border-outline bg-surface-linen hover:border-saffron-tangerine"
                }`}
              >
                <span
                  className={`material-symbols-outlined text-headline-md ${
                    !hasStaticCanvas ? "text-primary" : "text-on-surface"
                  }`}
                  aria-hidden="true"
                >
                  videocam
                </span>
                <span className="font-label text-label-lg text-on-surface">Live Camera</span>
              </button>

              <button
                type="button"
                onClick={() => uploadInputRef.current?.click()}
                className={`min-h-11 p-4 rounded-[20px] flex flex-col items-start gap-2 transition-colors ${
                  uploadedImageDataUrl && !activeDemoId
                    ? "border-2 border-primary bg-primary-container/50"
                    : "border border-outline bg-surface-linen hover:border-saffron-tangerine"
                }`}
              >
                <span
                  className={`material-symbols-outlined text-headline-md ${
                    uploadedImageDataUrl && !activeDemoId ? "text-primary" : "text-on-surface"
                  }`}
                  aria-hidden="true"
                >
                  upload_file
                </span>
                <span className="font-label text-label-lg text-on-surface">Upload Photo</span>
              </button>

              <input
                ref={uploadInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/*"
                onChange={handleModalFileUpload}
                className="hidden"
                aria-label="Upload paper form photo"
              />
            </div>

            <div className="flex flex-col gap-2.5">
              <span className="font-label text-label-sm text-on-surface-variant">
                AUTHENTIC INDIAN DEMO FORMS
              </span>
              {DEMO_FORMS.map((form, idx) => {
                const selected = activeDemoId === form.id;
                return (
                  <button
                    key={form.id}
                    type="button"
                    onClick={() => {
                      setUploadedImageDataUrl(null);
                      setFrameFrozen(false);
                      setActiveDemoId(form.id);
                      setDemoDrawerOpen(false);
                    }}
                    className={`w-full p-3.5 rounded-[20px] border flex items-center justify-between gap-3 text-left transition-colors ${
                      selected
                        ? "border-primary bg-surface-linen"
                        : "border-outline bg-surface hover:border-saffron-tangerine"
                    }`}
                  >
                    <span className="font-label text-label-lg text-on-surface truncate">
                      {idx + 1}. {form.title}
                    </span>
                    {selected ? (
                      <span className="px-2.5 py-0.5 rounded-full bg-error-container text-on-error-container font-mono text-mono-sm shrink-0">
                        ACTIVE
                      </span>
                    ) : (
                      <span className="font-label text-label-sm text-primary shrink-0">Load</span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function ScanPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-surface text-body-md text-on-surface-variant">
          Loading Bhasha-Setu Live Co-Pilot Studio...
        </div>
      }
    >
      <ScanWorkspace />
    </Suspense>
  );
}
