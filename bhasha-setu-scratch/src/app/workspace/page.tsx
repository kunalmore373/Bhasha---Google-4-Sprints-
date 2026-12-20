"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { LANGUAGES, type FormChecklistRecord, type LanguageCode } from "@/lib/types";
import { listRecentChecklists } from "@/lib/firebase";
import { OfflineReadyBanner } from "@/components/OfflineReadyBanner";

const LANG_STORAGE_KEY = "bhasha_setu_lang";
const UPLOADED_FORM_STORAGE_KEY = "bhasha_setu_uploaded_form";
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

interface LanguageOption {
  code: LanguageCode;
  title: string;
  subtitle: string;
  isDevanagari: boolean;
}

const LANGUAGE_OPTIONS: LanguageOption[] = [
  {
    code: "mr",
    title: "मराठी (Marathi)",
    subtitle: "पुणे, मुंबई, ग्रामीण महाराष्ट्र",
    isDevanagari: true,
  },
  {
    code: "hi",
    title: "हिन्दी (Hindi)",
    subtitle: "सरल बोलचाल की भाषा",
    isDevanagari: true,
  },
  {
    code: "en",
    title: "English / Hinglish",
    subtitle: "Mix of Hindi & English terms",
    isDevanagari: false,
  },
];

function readSavedLanguage(): LanguageCode | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(LANG_STORAGE_KEY);
    return raw === "mr" || raw === "hi" || raw === "en" ? raw : null;
  } catch {
    return null;
  }
}

function writeSavedLanguage(code: LanguageCode): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LANG_STORAGE_KEY, code);
  } catch {
    // Ignore storage quota or private-browsing SecurityError
  }
}

function formatChecklistDate(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return "Cached";
  const now = new Date();
  const isToday =
    parsed.getFullYear() === now.getFullYear() &&
    parsed.getMonth() === now.getMonth() &&
    parsed.getDate() === now.getDate();
  if (isToday) {
    return `Today, ${parsed.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`;
  }
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday =
    parsed.getFullYear() === yesterday.getFullYear() &&
    parsed.getMonth() === yesterday.getMonth() &&
    parsed.getDate() === yesterday.getDate();
  if (isYesterday) return "Yesterday";
  return parsed.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

function downscaleImageFile(file: File, maxDimension = 1280, quality = 0.84): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read selected file."));
    reader.onload = () => {
      const rawDataUrl = typeof reader.result === "string" ? reader.result : "";
      if (!rawDataUrl) {
        reject(new Error("Empty file data."));
        return;
      }
      const img = new Image();
      img.onerror = () => reject(new Error("Invalid image file."));
      img.onload = () => {
        const scale = Math.min(1, maxDimension / Math.max(1, img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(rawDataUrl);
          return;
        }
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
  });
}

export default function WorkspacePage() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [selectedLang, setSelectedLang] = useState<LanguageCode>("mr");
  const [recentChecklists, setRecentChecklists] = useState<FormChecklistRecord[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  useEffect(() => {
    const saved = readSavedLanguage();
    if (saved) setSelectedLang(saved);

    let active = true;
    void listRecentChecklists()
      .then((items) => {
        if (active && Array.isArray(items)) {
          setRecentChecklists(items);
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  const handleSelectLang = (code: LanguageCode) => {
    setSelectedLang(code);
    writeSavedLanguage(code);
  };

  const handleUploadClick = () => {
    setUploadError(null);
    fileInputRef.current?.click();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setUploadError("Please select a JPG, PNG, or WebP photo of your paper form.");
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setUploadError("Image is larger than 10 MB. Please choose a smaller photo.");
      return;
    }

    setUploading(true);
    setUploadError(null);
    try {
      const dataUrl = await downscaleImageFile(file);
      window.sessionStorage.setItem(
        UPLOADED_FORM_STORAGE_KEY,
        JSON.stringify({
          dataUrl,
          fileName: file.name || "Uploaded Form",
          uploadedAt: Date.now(),
        }),
      );
      window.location.assign(`/scan?lang=${selectedLang}&upload=1`);
    } catch {
      setUploadError("Could not load that photo. Please try another JPG or PNG image.");
      setUploading(false);
    }
  };

  return (
    <div className="min-h-screen bg-surface text-on-surface flex flex-col">
      {/* App Shell Header */}
      <header className="sticky top-0 z-30 bg-surface/90 backdrop-blur-md border-b border-outline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <Link href="/" className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-[16px] bg-primary flex items-center justify-center text-on-primary">
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                document_scanner
              </span>
            </div>
            <div>
              <span className="font-headline text-title-lg text-on-surface">Bhasha-Setu 2.0</span>
              <span className="ml-2 font-devanagari text-devanagari-md text-primary">कार्यक्षेत्र</span>
            </div>
          </Link>

          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-secondary-container text-on-secondary-container font-label text-label-sm">
              <span
                className="material-symbols-outlined text-secondary text-body-md"
                aria-hidden="true"
              >
                airplanemode_active
              </span>
              <span>Offline Ready ({recentChecklists.length} Cached)</span>
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-surface-container-low border border-outline text-on-surface font-label text-label-sm">
              <span
                className="material-symbols-outlined text-secondary text-body-md"
                aria-hidden="true"
              >
                shield_lock
              </span>
              <span>Zero-PII Mode</span>
            </span>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-8 flex flex-col gap-10">
        <OfflineReadyBanner cachedCount={recentChecklists.length} />

        {/* Step 1: Choose Spoken Language */}
        <section className="flex flex-col gap-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h1 className="font-headline text-headline-lg-mobile sm:text-headline-lg text-on-surface">
                What language would you like to speak?
              </h1>
              <p className="font-devanagari text-devanagari-md text-on-surface-variant">
                तुमची भाषा निवडा आणि फॉर्म स्कॅन सुरू करा
              </p>
            </div>
          </div>

          <div
            className="grid grid-cols-1 sm:grid-cols-3 gap-4"
            role="group"
            aria-label="Choose spoken language"
          >
            {LANGUAGE_OPTIONS.map((opt) => {
              const active = selectedLang === opt.code;
              return (
                <button
                  key={opt.code}
                  type="button"
                  aria-pressed={active}
                  onClick={() => handleSelectLang(opt.code)}
                  className={`min-h-11 p-5 rounded-[20px] text-left flex items-center justify-between gap-3 transition-colors duration-state-change ${
                    active
                      ? "border-2 border-primary bg-primary-container/60"
                      : "border border-outline bg-surface-container hover:border-saffron-tangerine"
                  }`}
                >
                  <div>
                    <span
                      className={`${
                        opt.isDevanagari ? "font-devanagari" : "font-headline"
                      } text-headline-md text-on-surface block`}
                    >
                      {opt.title}
                    </span>
                    <span className="font-body text-body-md text-on-surface-variant">
                      {opt.subtitle}
                    </span>
                  </div>
                  <span
                    className={`material-symbols-outlined text-headline-md shrink-0 ${
                      active ? "text-primary" : "text-on-surface-variant"
                    }`}
                    aria-hidden="true"
                  >
                    {active ? "check_circle" : "radio_button_unchecked"}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Step 2: Launch Scanner or Upload */}
        <section className="flex flex-col gap-3">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <Link
              href={`/scan?lang=${selectedLang}`}
              className="bg-primary text-on-primary rounded-[28px] p-7 flex items-center justify-between gap-6 hover:bg-saffron-tangerine transition-colors duration-state-change shadow-sm"
            >
              <div className="flex flex-col gap-2">
                <span className="inline-flex items-center gap-1.5 self-start px-3 py-1 rounded-full bg-on-primary text-primary font-mono text-mono-sm">
                  1 FPS LIVE + VOICE
                </span>
                <h2 className="font-headline text-headline-md">Launch Live Camera / Webcam</h2>
                <p className="font-body text-body-md text-on-primary">
                  Point at any physical paper form for real-time trap alerts &amp; Barge-In Q&amp;A.
                </p>
              </div>
              <div className="w-14 h-14 rounded-full bg-on-primary/20 flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-headline-lg" aria-hidden="true">
                  videocam
                </span>
              </div>
            </Link>

            <button
              type="button"
              onClick={handleUploadClick}
              disabled={uploading}
              className="bg-surface-container border border-outline rounded-[28px] p-7 flex items-center justify-between gap-6 text-left hover:border-saffron-tangerine transition-colors duration-state-change disabled:opacity-60"
            >
              <div className="flex flex-col gap-2">
                <span className="inline-flex items-center gap-1.5 self-start px-3 py-1 rounded-full bg-surface-container-low text-on-surface-variant font-mono text-mono-sm">
                  JPG • PNG • WEBP
                </span>
                <h2 className="font-headline text-headline-md text-on-surface">
                  {uploading ? "Preparing Form Photo…" : "Upload Form Photo"}
                </h2>
                <p className="font-body text-body-md text-on-surface-variant">
                  Already clicked a photo on WhatsApp or phone? Upload for instant Ghost-Fill.
                </p>
              </div>
              <div className="w-14 h-14 rounded-full bg-primary-container text-primary flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-headline-lg" aria-hidden="true">
                  upload_file
                </span>
              </div>
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/*"
              onChange={(e) => void handleFileChange(e)}
              className="hidden"
              aria-label="Upload paper form photo"
            />
          </div>

          {uploadError && (
            <div
              role="alert"
              className="rounded-[16px] border border-error/30 bg-error-container px-4 py-3 text-body-md text-on-error-container flex items-center gap-2"
            >
              <span className="material-symbols-outlined text-error text-title-lg" aria-hidden="true">
                error
              </span>
              <span>{uploadError}</span>
            </div>
          )}
        </section>

        {/* Step 3: 1-Click Authentic Indian Demo Forms */}
        <section className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-headline text-headline-md text-on-surface">
              1-Click Authentic Indian Demo Forms
            </h2>
            <span className="font-body text-body-md text-on-surface-variant">
              No camera needed to test • Launches in {LANGUAGES[selectedLang].englishName}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5 items-stretch">
            <Link
              href={`/scan?lang=${selectedLang}&demo=predatory-loan`}
              className="bg-surface-container border border-outline rounded-[20px] p-6 flex flex-col justify-between gap-4 hover:border-error transition-colors duration-state-change"
            >
              <div className="flex flex-col gap-2">
                <span className="self-start px-3 py-1 rounded-full bg-error-container text-on-error-container font-label text-label-sm">
                  78% High Risk Demo
                </span>
                <h3 className="font-title text-title-lg text-on-surface">
                  Predatory Personal Loan Trap
                </h3>
                <p className="font-devanagari text-devanagari-md text-on-surface-variant">
                  ३६% दंड व्याज, ECS ऑटो-डेबिट व लपलेला विमा
                </p>
              </div>
              <div className="flex items-center justify-between pt-3 border-t border-outline">
                <span className="font-label text-label-lg text-primary">Test in Studio</span>
                <span className="material-symbols-outlined text-primary" aria-hidden="true">
                  arrow_forward
                </span>
              </div>
            </Link>

            <Link
              href={`/scan?lang=${selectedLang}&demo=ladki-bahin`}
              className="bg-surface-container border border-outline rounded-[20px] p-6 flex flex-col justify-between gap-4 hover:border-secondary transition-colors duration-state-change"
            >
              <div className="flex flex-col gap-2">
                <span className="self-start px-3 py-1 rounded-full bg-secondary-container text-on-secondary-container font-label text-label-sm">
                  Official ₹0 Fee Demo
                </span>
                <h3 className="font-title text-title-lg text-on-surface">
                  Majhi Ladki Bahin Yojana
                </h3>
                <p className="font-devanagari text-devanagari-md text-on-surface-variant">
                  माझी लाडकी बहीण योजना — आधार व बँक खात्याची तपासणी
                </p>
              </div>
              <div className="flex items-center justify-between pt-3 border-t border-outline">
                <span className="font-label text-label-lg text-secondary">Test in Studio</span>
                <span className="material-symbols-outlined text-secondary" aria-hidden="true">
                  arrow_forward
                </span>
              </div>
            </Link>

            <Link
              href={`/scan?lang=${selectedLang}&demo=bank-kyc`}
              className="bg-surface-container border border-outline rounded-[20px] p-6 flex flex-col justify-between gap-4 hover:border-saffron-tangerine transition-colors duration-state-change"
            >
              <div className="flex flex-col gap-2">
                <span className="self-start px-3 py-1 rounded-full bg-tertiary-container text-tertiary font-label text-label-sm">
                  Zero-PII Ghost-Fill Demo
                </span>
                <h3 className="font-title text-title-lg text-on-surface">
                  Bank Re-KYC &amp; PAN Update
                </h3>
                <p className="font-devanagari text-devanagari-md text-on-surface-variant">
                  बँक केवायसी फॉर्म — निळ्या शाईत BLOCK LETTERS मार्गदर्शन
                </p>
              </div>
              <div className="flex items-center justify-between pt-3 border-t border-outline">
                <span className="font-label text-label-lg text-primary">Test in Studio</span>
                <span className="material-symbols-outlined text-primary" aria-hidden="true">
                  arrow_forward
                </span>
              </div>
            </Link>
          </div>
        </section>

        {/* Saved Offline Checklists History Grid */}
        <section className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-headline text-headline-md text-on-surface">
              Saved Offline Checklists
            </h2>
            <span className="font-mono text-mono-sm text-secondary">CACHED ON DEVICE</span>
          </div>

          {recentChecklists.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {recentChecklists.slice(0, 6).map((item) => {
                const riskLevel = item.riskAudit?.dangerLevel;
                const alertCount = (item.riskAlerts ?? []).length;
                const fieldCount = (item.fields ?? []).length;
                const isDanger =
                  riskLevel === "high_risk" ||
                  riskLevel === "predatory_trap" ||
                  alertCount > 0;
                const rawScore = item.riskAudit?.dangerNormalized;
                const pct =
                  typeof rawScore === "number" && Number.isFinite(rawScore)
                    ? Math.round(rawScore > 1 ? rawScore : rawScore * 100)
                    : 78;

                return (
                  <Link
                    key={item.id}
                    href={`/checklist/${item.id}`}
                    className="bg-surface-container border border-outline hover:border-primary rounded-[20px] p-5 flex flex-col gap-3 transition-colors duration-state-change"
                  >
                    <div className="flex items-center justify-between gap-2">
                      {isDanger ? (
                        <span className="px-2.5 py-1 rounded-full bg-error-container text-on-error-container font-mono text-mono-sm tabular-nums">
                          RISK {pct}%
                        </span>
                      ) : (
                        <span className="px-2.5 py-1 rounded-full bg-secondary-container text-on-secondary-container font-mono text-mono-sm tabular-nums">
                          SAFE ₹0
                        </span>
                      )}
                      <span className="font-body text-label-sm text-on-surface-variant">
                        {formatChecklistDate(item.createdAt)}
                      </span>
                    </div>
                    <h3 className="font-title text-title-lg text-on-surface truncate">
                      {item.documentTitle}
                    </h3>
                    <p className="font-body text-body-md text-on-surface-variant">
                      {alertCount > 0 ? `${alertCount} traps flagged` : `${fieldCount} fields ready`}{" "}
                      •{" "}
                      {item.audioBriefDataUrl
                        ? `${LANGUAGES[item.language]?.englishName ?? "Vernacular"} WAV ready offline`
                        : `${item.piiRedactedCount ?? 0} PII fields masked`}
                    </p>
                  </Link>
                );
              })}
            </div>
          ) : (
            <div className="bg-surface-linen border border-outline rounded-[20px] p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex flex-col gap-1">
                <h3 className="font-title text-title-lg text-on-surface">
                  No offline checklists saved on this device yet
                </h3>
                <p className="font-body text-body-md text-on-surface-variant">
                  Scan a form or run any 1-click demo above — your Ghost-Fill guide and audio brief
                  will automatically cache here for airplane-mode village access.
                </p>
              </div>
              <Link
                href={`/scan?lang=${selectedLang}&demo=predatory-loan`}
                className="inline-flex items-center justify-center gap-2 min-h-11 px-5 py-2.5 rounded-full bg-primary text-on-primary font-label text-label-lg hover:bg-saffron-tangerine transition-colors duration-state-change shrink-0"
              >
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  play_arrow
                </span>
                <span>Try Loan Trap Demo</span>
              </Link>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
