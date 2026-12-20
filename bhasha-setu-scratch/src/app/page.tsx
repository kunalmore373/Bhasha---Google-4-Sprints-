"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { LANGUAGES, type FormChecklistRecord, type LanguageCode } from "@/lib/types";
import { DEMO_FORMS } from "@/lib/demoForms";
import { listRecentChecklists } from "@/lib/firebase";

const LANG_STORAGE_KEY = "bhasha_setu_lang";

const DESKTOP_HERO_COPY: Record<LanguageCode, { title: string; dev: string }> = {
  mr: {
    title: "Never sign a hidden loan trap or pay a ₹500 middleman again.",
    dev: "कागदपत्रांवर कॅमेरा धरा, मराठीत बोला — लपलेले ३६% व्याज सापळे ओळखा आणि निळ्या शाईत अचूक Ghost-Fill पहा.",
  },
  hi: {
    title: "Never sign a hidden loan trap or pay a ₹500 middleman again.",
    dev: "फॉर्म पर कैमरा रखें, हिन्दी में बोलें — छुपा हुआ ३६% ब्याज जाल पहचानें और नीली स्याही में सटीक Ghost-Fill देखें।",
  },
  en: {
    title: "Never sign a hidden loan trap or pay a ₹500 middleman again.",
    dev: "Camera form par rakho, Hinglish mein puchho — hidden 36% interest traps pakdo aur royal-blue Ghost-Fill dekho.",
  },
};

const MOBILE_HERO_COPY: Record<
  LanguageCode,
  {
    title: string;
    dev: string;
    loanSub: string;
    schemeSub: string;
    kycSub: string;
    scanCta: string;
  }
> = {
  mr: {
    title: "Spot hidden loan traps & fill forms in your language.",
    dev: "कागदपत्रांवर कॅमेरा धरा — ३६% व्याज सापळे ओळखा आणि निळ्या शाईत Ghost-Fill पहा.",
    loanSub: "३६% व्याज + ECS ऑटो-डेबिट",
    schemeSub: "अधिकृत शुल्क ₹० • आधार लिंक",
    kycSub: "CKYC नियम • चौकटीत सही",
    scanCta: "Scan Paper Form Now",
  },
  hi: {
    title: "Spot hidden loan traps & fill forms in your language.",
    dev: "कागज़ पर कैमरा रखें — ३६% ब्याज जाल पहचानें और नीली स्याही में Ghost-Fill देखें।",
    loanSub: "३६% दंड ब्याज + ECS ऑटो-डेबिट",
    schemeSub: "आधिकारिक शुल्क ₹० • आधार लिंक",
    kycSub: "CKYC नियम • बॉक्स में हस्ताक्षर",
    scanCta: "Scan Paper Form Now",
  },
  en: {
    title: "Spot hidden loan traps & fill forms in your language.",
    dev: "Point your camera at any form — catch 36% interest traps and see royal-blue Ghost-Fill.",
    loanSub: "36% penal fee + ECS Auto-Debit",
    schemeSub: "Official Fee ₹0 • Aadhaar DBT",
    kycSub: "CKYC jargon • Sign inside box",
    scanCta: "Scan Paper Form Now",
  },
};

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

export default function HomePage() {
  const [selectedLang, setSelectedLang] = useState<LanguageCode>("mr");
  const [sliderVal, setSliderVal] = useState<number>(48);
  const [recentChecklists, setRecentChecklists] = useState<FormChecklistRecord[]>([]);
  const baContainerRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef<boolean>(false);

  useEffect(() => {
    const saved = readSavedLanguage();
    if (saved) {
      setSelectedLang(saved);
    }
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

  const handleSelectLang = (lang: LanguageCode) => {
    setSelectedLang(lang);
    writeSavedLanguage(lang);
  };

  const clampSlider = (raw: number) => Math.min(90, Math.max(10, Math.round(raw)));

  const updateSliderFromClientX = (clientX: number) => {
    const rect = baContainerRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setSliderVal(clampSlider(pct));
  };

  const desktopCopy = DESKTOP_HERO_COPY[selectedLang];
  const mobileCopy = MOBILE_HERO_COPY[selectedLang];

  return (
    <div className="bg-surface text-on-surface">
      {/* =====================================================================
          1. MOBILE PWA VIEW (< md) — Exact Stitch Mobile Layout
         ===================================================================== */}
      <div className="md:hidden min-h-dvh flex flex-col pb-24">
        {/* Mobile Top Bar */}
        <header className="sticky top-0 z-30 bg-surface/90 backdrop-blur-md border-b border-outline px-4 py-3 flex items-center justify-between gap-2">
          <a href="#mobile-top" className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-[16px] bg-primary flex items-center justify-center text-on-primary shrink-0">
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                document_scanner
              </span>
            </div>
            <div className="min-w-0">
              <span className="font-headline text-label-lg text-on-surface block truncate">
                Bhasha-Setu 2.0
              </span>
              <span className="font-devanagari text-label-sm text-primary block">भाषा-सेतू</span>
            </div>
          </a>

          <div
            className="inline-flex items-center p-1 rounded-full bg-surface-container-low border border-outline shrink-0"
            role="group"
            aria-label="Mobile language toggle"
          >
            <button
              type="button"
              aria-pressed={selectedLang === "mr"}
              onClick={() => handleSelectLang("mr")}
              className={`px-2.5 py-1 rounded-full font-devanagari text-label-sm transition-colors duration-state-change ${
                selectedLang === "mr" ? "bg-primary text-on-primary" : "text-on-surface-variant"
              }`}
            >
              मराठी
            </button>
            <button
              type="button"
              aria-pressed={selectedLang === "hi"}
              onClick={() => handleSelectLang("hi")}
              className={`px-2.5 py-1 rounded-full font-devanagari text-label-sm transition-colors duration-state-change ${
                selectedLang === "hi" ? "bg-primary text-on-primary" : "text-on-surface-variant"
              }`}
            >
              हिन्दी
            </button>
            <button
              type="button"
              aria-pressed={selectedLang === "en"}
              onClick={() => handleSelectLang("en")}
              className={`px-2.5 py-1 rounded-full font-label text-label-sm transition-colors duration-state-change ${
                selectedLang === "en" ? "bg-primary text-on-primary" : "text-on-surface-variant"
              }`}
            >
              EN
            </button>
          </div>
        </header>

        <main id="mobile-top" className="flex-1 px-4 pt-6 flex flex-col gap-6">
          {/* Trust Badge + Workspace Hub Link */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-secondary-container text-on-secondary-container">
              <span className="material-symbols-outlined text-secondary text-body-md" aria-hidden="true">
                verified_user
              </span>
              <span className="font-label text-label-sm">Zero-PII • Works on ₹8,000 Phones</span>
            </div>
            <Link
              href="/workspace"
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-primary-container text-primary font-label text-label-sm"
            >
              <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                grid_view
              </span>
              <span>Workspace Hub</span>
            </Link>
          </div>

          {/* Hero Copy */}
          <div className="flex flex-col gap-3">
            <h1 className="font-display text-display-lg-mobile text-on-surface text-balance">
              {mobileCopy.title}
            </h1>
            <p className="font-devanagari text-devanagari-md text-primary text-pretty">
              {mobileCopy.dev}
            </p>
          </div>

          {/* Mobile Before/After Preview Card */}
          <div className="bg-surface-container border border-outline rounded-[20px] p-4 flex flex-col gap-3 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="font-label text-label-sm text-on-surface">
                Before / After Ghost-Fill
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-error-container text-on-error-container font-mono text-mono-sm">
                3 TRAPS
              </span>
            </div>

            <div className="rounded-[16px] border border-outline bg-surface-linen p-3 flex flex-col gap-2.5">
              <div>
                <span className="font-label text-label-sm text-on-surface-variant block mb-1">
                  APPLICANT NAME (BLOCK LETTERS)
                </span>
                <div className="h-9 rounded-[8px] border-2 border-tertiary bg-tertiary-container px-2.5 flex items-center">
                  <span className="font-mono text-mono-sm text-tertiary">RAMESH V. PATIL</span>
                </div>
              </div>
              <div className="p-2.5 rounded-[8px] border border-error bg-error-container flex items-center justify-between gap-2">
                <span className="font-label text-label-sm text-on-error-container">
                  TRAP: 36% Penal Interest
                </span>
                <span
                  className="material-symbols-outlined text-error text-title-lg"
                  aria-hidden="true"
                >
                  warning
                </span>
              </div>
            </div>
          </div>

          {/* Impact Strip */}
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-surface-container border border-outline rounded-[20px] p-4">
              <span className="font-label text-label-sm text-on-surface-variant block">
                Middleman
              </span>
              <span className="font-mono text-headline-md text-error tabular-nums">₹500+</span>
            </div>
            <div className="bg-surface-container border border-secondary/30 rounded-[20px] p-4">
              <span className="font-label text-label-sm text-secondary block">Official Fee</span>
              <span className="font-mono text-headline-md text-secondary tabular-nums">
                ₹0 Safe
              </span>
            </div>
          </div>

          {/* 3 Quick Demo Forms */}
          <section className="flex flex-col gap-3">
            <h2 className="font-headline text-headline-lg-mobile text-on-surface">
              Try 1-Tap Demo Forms
            </h2>

            <Link
              href={`/scan?lang=${selectedLang}&demo=predatory-loan`}
              className="bg-surface-container border border-outline active:bg-surface-linen rounded-[20px] p-4 flex items-center justify-between gap-3 transition-colors"
            >
              <div>
                <p className="font-title text-label-lg text-on-surface">Personal Loan Trap</p>
                <p className="font-devanagari text-label-sm text-error">{mobileCopy.loanSub}</p>
              </div>
              <span className="material-symbols-outlined text-primary" aria-hidden="true">
                arrow_forward
              </span>
            </Link>

            <Link
              href={`/scan?lang=${selectedLang}&demo=ladki-bahin`}
              className="bg-surface-container border border-outline active:bg-surface-linen rounded-[20px] p-4 flex items-center justify-between gap-3 transition-colors"
            >
              <div>
                <p className="font-title text-label-lg text-on-surface">Ladki Bahin Yojana</p>
                <p className="font-devanagari text-label-sm text-secondary">
                  {mobileCopy.schemeSub}
                </p>
              </div>
              <span className="material-symbols-outlined text-primary" aria-hidden="true">
                arrow_forward
              </span>
            </Link>

            <Link
              href={`/scan?lang=${selectedLang}&demo=bank-kyc`}
              className="bg-surface-container border border-outline active:bg-surface-linen rounded-[20px] p-4 flex items-center justify-between gap-3 transition-colors"
            >
              <div>
                <p className="font-title text-label-lg text-on-surface">Bank Re-KYC Form</p>
                <p className="font-devanagari text-label-sm text-tertiary">{mobileCopy.kycSub}</p>
              </div>
              <span className="material-symbols-outlined text-primary" aria-hidden="true">
                arrow_forward
              </span>
            </Link>
          </section>

          {/* Saved Offline Checklists (shown on mobile if user has saved guides) */}
          {recentChecklists.length > 0 && (
            <section className="flex flex-col gap-2.5 pb-2">
              <div className="flex items-center justify-between">
                <h2 className="font-title text-label-lg text-on-surface">
                  Saved Offline Checklists
                </h2>
                <span className="font-label text-label-sm text-secondary">Offline Ready</span>
              </div>
              {recentChecklists.slice(0, 3).map((item) => (
                <Link
                  key={item.id}
                  href={`/checklist/${item.id}`}
                  className="bg-surface-linen border border-outline rounded-[16px] px-4 py-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="font-label text-label-lg text-on-surface truncate">
                      {item.documentTitle}
                    </p>
                    <p className="font-body text-label-sm text-on-surface-variant">
                      {LANGUAGES[item.language]?.nativeName ?? "मराठी"} •{" "}
                      {(item.fields ?? []).length} fields
                    </p>
                  </div>
                  <span
                    className="material-symbols-outlined text-primary shrink-0"
                    aria-hidden="true"
                  >
                    chevron_right
                  </span>
                </Link>
              ))}
            </section>
          )}
        </main>

        {/* Sticky Bottom Mobile Action */}
        <div className="fixed bottom-0 inset-x-0 z-30 bg-surface/95 backdrop-blur-md border-t border-outline p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <Link
            href={`/scan?lang=${selectedLang}`}
            className="w-full min-h-11 py-3 px-6 rounded-full bg-primary text-on-primary font-label text-label-lg flex items-center justify-center gap-2 shadow-sm active:scale-[0.99] transition-transform"
          >
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              photo_camera
            </span>
            <span>{mobileCopy.scanCta}</span>
          </Link>
        </div>
      </div>

      {/* =====================================================================
          2. DESKTOP / WEB VIEW (>= md) — Exact Stitch Desktop Layout
         ===================================================================== */}
      <div className="hidden md:flex min-h-screen relative overflow-x-hidden flex-col">
        {/* Floating Warm Saffron/Amber Ambient Orb */}
        <div
          className="ambient-orb pointer-events-none absolute -top-24 right-0 w-96 h-96 rounded-full"
          aria-hidden="true"
        />

        {/* Top Navbar */}
        <header className="sticky top-0 z-30 bg-surface/85 backdrop-blur-md border-b border-outline">
          <div className="max-w-7xl mx-auto px-8 py-4 flex flex-wrap items-center justify-between gap-4">
            <a href="#top" className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-[16px] bg-primary flex items-center justify-center text-on-primary shadow-sm">
                <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
                  document_scanner
                </span>
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-headline text-title-lg text-on-surface">
                    Bhasha-Setu 2.0
                  </span>
                  <span className="font-devanagari text-devanagari-md text-primary">भाषा-सेतू</span>
                </div>
                <p className="font-body text-label-sm text-on-surface-variant">
                  Vernacular Paperwork Guardian
                </p>
              </div>
            </a>

            <nav className="hidden lg:flex items-center gap-8" aria-label="Primary navigation">
              <a
                href="#impact"
                className="font-label text-label-lg text-on-surface-variant hover:text-on-surface transition-colors duration-state-change"
              >
                Why Bhasha-Setu
              </a>
              <a
                href="#models"
                className="font-label text-label-lg text-on-surface-variant hover:text-on-surface transition-colors duration-state-change"
              >
                5-Model AI
              </a>
              <a
                href="#walkthrough"
                className="font-label text-label-lg text-on-surface-variant hover:text-on-surface transition-colors duration-state-change"
              >
                How It Works
              </a>
              <a
                href="#demo"
                className="font-label text-label-lg text-on-surface-variant hover:text-on-surface transition-colors duration-state-change"
              >
                Demo Forms
              </a>
              <a
                href="#trust"
                className="font-label text-label-lg text-on-surface-variant hover:text-on-surface transition-colors duration-state-change"
              >
                Zero-PII Trust
              </a>
            </nav>

            <div className="flex flex-wrap items-center gap-3">
              {/* Live Language Toggle */}
              <div
                className="inline-flex items-center p-1 rounded-full bg-surface-container-low border border-outline"
                role="group"
                aria-label="Language toggle"
              >
                <button
                  type="button"
                  aria-pressed={selectedLang === "mr"}
                  onClick={() => handleSelectLang("mr")}
                  className={`px-3 py-1.5 rounded-full font-devanagari text-label-sm transition-colors duration-state-change ${
                    selectedLang === "mr"
                      ? "bg-primary text-on-primary"
                      : "text-on-surface-variant hover:text-on-surface"
                  }`}
                >
                  मराठी
                </button>
                <button
                  type="button"
                  aria-pressed={selectedLang === "hi"}
                  onClick={() => handleSelectLang("hi")}
                  className={`px-3 py-1.5 rounded-full font-devanagari text-label-sm transition-colors duration-state-change ${
                    selectedLang === "hi"
                      ? "bg-primary text-on-primary"
                      : "text-on-surface-variant hover:text-on-surface"
                  }`}
                >
                  हिन्दी
                </button>
                <button
                  type="button"
                  aria-pressed={selectedLang === "en"}
                  onClick={() => handleSelectLang("en")}
                  className={`px-3 py-1.5 rounded-full font-label text-label-sm transition-colors duration-state-change ${
                    selectedLang === "en"
                      ? "bg-primary text-on-primary"
                      : "text-on-surface-variant hover:text-on-surface"
                  }`}
                >
                  Hinglish
                </button>
              </div>

              <Link
                href="/workspace"
                className="inline-flex items-center justify-center gap-2 min-h-11 px-6 py-2.5 rounded-full bg-primary text-on-primary font-label text-label-lg hover:bg-saffron-tangerine transition-colors duration-state-change shadow-sm shrink-0"
              >
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  qr_code_scanner
                </span>
                <span>Open Co-Pilot</span>
              </Link>
            </div>
          </div>
        </header>

        <main id="top" className="flex-1">
          {/* Hero Section */}
          <section className="max-w-7xl mx-auto px-8 pt-12 pb-16">
            <div className="grid grid-cols-12 gap-10 items-center">
              {/* Left Copy */}
              <div className="col-span-12 lg:col-span-6 flex flex-col gap-6">
                <div className="inline-flex items-center gap-2 self-start px-4 py-1.5 rounded-full bg-secondary-container border border-secondary/20 text-on-secondary-container">
                  <span
                    className="material-symbols-outlined text-secondary text-body-lg"
                    aria-hidden="true"
                  >
                    verified_user
                  </span>
                  <span className="font-label text-label-sm">
                    Built for India • DPDP Zero-PII • Powered by Google Gemini
                  </span>
                </div>

                <h1 className="font-display text-display-lg text-on-surface text-balance">
                  {desktopCopy.title}
                </h1>

                <p className="font-devanagari text-devanagari-lg text-primary text-pretty">
                  {desktopCopy.dev}
                </p>

                <p className="font-body text-body-lg text-on-surface-variant max-w-prose text-pretty">
                  Point your phone or webcam at any English loan agreement, Ladki Bahin Yojana form,
                  or Bank Re-KYC paper. Get instant spoken warnings, royal-blue BLOCK LETTER
                  Ghost-Fill overlays, and verified ₹0 official fees.
                </p>

                <div className="flex flex-wrap items-center gap-4 pt-2">
                  <Link
                    href={`/scan?lang=${selectedLang}`}
                    className="inline-flex items-center justify-center gap-2 min-h-11 px-7 py-3.5 rounded-full bg-primary text-on-primary font-label text-label-lg hover:bg-saffron-tangerine transition-colors duration-state-change warm-shadow"
                  >
                    <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                      photo_camera
                    </span>
                    <span>Scan Paper Form Now</span>
                  </Link>
                  <a
                    href="#demo"
                    className="inline-flex items-center justify-center gap-2 min-h-11 px-6 py-3.5 rounded-full bg-surface-container/90 border border-outline text-on-surface font-label text-label-lg hover:bg-surface-container-low transition-colors duration-state-change"
                  >
                    <span
                      className="material-symbols-outlined text-title-lg text-primary"
                      aria-hidden="true"
                    >
                      play_circle
                    </span>
                    <span>Try 3 Demo Forms</span>
                  </a>
                </div>

                {/* Trust Micro-strip */}
                <div className="flex flex-wrap items-center gap-6 pt-3 text-on-surface-variant">
                  <div className="flex items-center gap-2">
                    <span
                      className="material-symbols-outlined text-secondary text-title-lg"
                      aria-hidden="true"
                    >
                      offline_pin
                    </span>
                    <span className="font-body text-body-md">Works offline in villages</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className="material-symbols-outlined text-secondary text-title-lg"
                      aria-hidden="true"
                    >
                      lock
                    </span>
                    <span className="font-body text-body-md">Aadhaar &amp; PAN auto-masked</span>
                  </div>
                </div>
              </div>

              {/* Right Interactive Before / After Ghost-Fill Preview */}
              <div className="col-span-12 lg:col-span-6">
                <div className="bg-surface-container/90 backdrop-blur-md border border-outline rounded-[28px] p-6 warm-shadow">
                  <div className="flex items-center justify-between gap-4 mb-4">
                    <div className="flex items-center gap-2">
                      <span
                        className="inline-block w-2.5 h-2.5 rounded-full bg-secondary"
                        aria-hidden="true"
                      />
                      <span className="font-label text-label-lg text-on-surface">
                        Interactive Ghost-Fill Preview
                      </span>
                    </div>
                    <span className="px-3 py-1 rounded-full bg-error-container text-on-error-container font-mono text-mono-sm tabular-nums">
                      RISK: 78% HIGH
                    </span>
                  </div>

                  {/* Before / After Container */}
                  <div
                    ref={baContainerRef}
                    onPointerDown={(e) => {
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
                    className="relative w-full h-96 rounded-[20px] border border-outline overflow-hidden select-none bg-surface-linen cursor-ew-resize"
                  >
                    {/* BEFORE LAYER: Blank Indian Loan Form */}
                    <div className="absolute inset-0 p-6 flex flex-col justify-between bg-surface-container">
                      <div>
                        <div className="flex items-center justify-between border-b border-outline pb-3 mb-4">
                          <div>
                            <p className="font-headline text-label-lg text-on-surface">
                              SURYA MICROFINANCE LTD.
                            </p>
                            <p className="font-body text-label-sm text-on-surface-variant">
                              PERSONAL LOAN AGREEMENT • FORM PL-204
                            </p>
                          </div>
                          <span className="px-2.5 py-1 rounded-[8px] border border-outline font-mono text-mono-sm text-on-surface-variant">
                            BEFORE: BLANK
                          </span>
                        </div>

                        <div className="grid grid-cols-2 gap-4 mb-4">
                          <div>
                            <p className="font-label text-label-sm text-on-surface-variant mb-1">
                              1. APPLICANT FULL NAME (BLOCK LETTERS)
                            </p>
                            <div className="h-10 rounded-[8px] border border-outline-variant bg-surface" />
                          </div>
                          <div>
                            <p className="font-label text-label-sm text-on-surface-variant mb-1">
                              2. LOAN AMOUNT (INR)
                            </p>
                            <div className="h-10 rounded-[8px] border border-outline-variant bg-surface" />
                          </div>
                        </div>

                        <div className="p-3 rounded-[8px] border border-outline bg-surface-linen mb-3">
                          <p className="font-body text-label-sm text-on-surface-variant">
                            Clause 7.2: Default triggers 36% p.a. penal interest compounded monthly.
                          </p>
                        </div>

                        <div className="flex items-center gap-2 p-2.5 rounded-[8px] border border-outline bg-surface-linen">
                          <span className="w-4 h-4 rounded-[4px] border border-on-surface-variant inline-flex items-center justify-center font-mono text-label-sm">
                            ✓
                          </span>
                          <span className="font-body text-label-sm text-on-surface-variant">
                            Pre-checked: ECS Auto-Debit + Bundled Credit Shield
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-3 border-t border-outline">
                        <span className="font-label text-label-sm text-on-surface-variant">
                          Applicant Signature
                        </span>
                        <div className="w-40 h-10 rounded-[8px] border border-outline-variant bg-surface" />
                      </div>
                    </div>

                    {/* AFTER LAYER: AI Ghost-Fill Overlay */}
                    <div
                      className="absolute inset-0 p-6 flex flex-col justify-between bg-surface-container"
                      style={{ clipPath: `inset(0 0 0 ${sliderVal}%)` }}
                    >
                      <div>
                        <div className="flex items-center justify-between border-b border-outline pb-3 mb-4">
                          <div>
                            <p className="font-headline text-label-lg text-on-surface">
                              SURYA MICROFINANCE LTD.
                            </p>
                            <p className="font-body text-label-sm text-on-surface-variant">
                              PERSONAL LOAN AGREEMENT • FORM PL-204
                            </p>
                          </div>
                          <span className="px-2.5 py-1 rounded-[8px] bg-tertiary-container text-tertiary font-mono text-mono-sm">
                            AFTER: GHOST-FILL
                          </span>
                        </div>

                        <div className="grid grid-cols-2 gap-4 mb-4">
                          <div>
                            <p className="font-label text-label-sm text-on-surface-variant mb-1">
                              1. APPLICANT FULL NAME (BLOCK LETTERS)
                            </p>
                            <div className="h-10 rounded-[8px] border-2 border-tertiary bg-tertiary-container px-3 flex items-center">
                              <span className="font-mono text-mono-md text-tertiary tracking-wider">
                                RAMESH V. PATIL
                              </span>
                            </div>
                          </div>
                          <div>
                            <p className="font-label text-label-sm text-on-surface-variant mb-1">
                              2. LOAN AMOUNT (INR)
                            </p>
                            <div className="h-10 rounded-[8px] border-2 border-tertiary bg-tertiary-container px-3 flex items-center">
                              <span className="font-mono text-mono-md text-tertiary tabular-nums">
                                ₹50,000 ONLY
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="p-3 rounded-[8px] border-2 border-error bg-error-container mb-3 flex items-center justify-between gap-2">
                          <p className="font-label text-label-sm text-on-error-container">
                            TRAP: 36% Penal Interest! Ask to strike off.
                          </p>
                          <span className="px-2 py-0.5 rounded-full bg-error text-on-error font-label text-label-sm">
                            TRAP
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2 p-2.5 rounded-[8px] border-2 border-error bg-error-container">
                          <span className="font-label text-label-sm text-on-error-container">
                            Uncheck ECS Auto-Debit &amp; Insurance!
                          </span>
                          <span
                            className="material-symbols-outlined text-error text-title-lg"
                            aria-hidden="true"
                          >
                            cancel
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-3 border-t border-outline">
                        <span className="font-label text-label-sm text-secondary">
                          Sign ONLY after fixing traps
                        </span>
                        <div className="w-40 h-10 rounded-full border-2 border-secondary bg-secondary-container flex items-center justify-center">
                          <span className="font-label text-label-sm text-secondary">
                            Sign Here (Marathi/EN)
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Drag Divider Line */}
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
                  </div>

                  {/* Range Control for Accessible Slider */}
                  <div className="mt-4 flex items-center gap-4">
                    <span className="font-label text-label-sm text-on-surface-variant">
                      Drag to compare
                    </span>
                    <input
                      type="range"
                      min={10}
                      max={90}
                      value={sliderVal}
                      aria-label="Compare blank form and Ghost-Fill overlay"
                      onChange={(e) => setSliderVal(clampSlider(Number(e.target.value)))}
                      className="flex-1 accent-primary cursor-pointer"
                    />
                    <span className="font-mono text-mono-sm text-primary">Royal-Blue Ink</span>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Impact Strip: ₹500 Middleman vs ₹3.50 AI */}
          <section id="impact" className="bg-surface-linen border-y border-outline py-10">
            <div className="max-w-7xl mx-auto px-8 grid grid-cols-3 gap-6">
              <div className="bg-surface-container/90 border border-outline rounded-[20px] p-6 flex items-center justify-between gap-4">
                <div>
                  <p className="font-label text-label-sm text-on-surface-variant">
                    Middleman / Agent Fee
                  </p>
                  <p className="font-mono text-headline-lg text-error tabular-nums">
                    ₹500 – ₹1,500
                  </p>
                  <p className="font-body text-body-md text-on-surface-variant">
                    Per form outside tehsil offices
                  </p>
                </div>
                <span
                  className="material-symbols-outlined text-headline-lg text-error"
                  aria-hidden="true"
                >
                  money_off
                </span>
              </div>

              <div className="bg-surface-container/90 border border-saffron-tangerine rounded-[20px] p-6 flex items-center justify-between gap-4 warm-shadow">
                <div>
                  <p className="font-label text-label-sm text-primary">Bhasha-Setu AI Cost</p>
                  <p className="font-mono text-headline-lg text-secondary tabular-nums">
                    ₹3.50 / scan
                  </p>
                  <p className="font-body text-body-md text-on-surface-variant">
                    Free for citizens via public DPI
                  </p>
                </div>
                <span
                  className="material-symbols-outlined text-headline-lg text-secondary"
                  aria-hidden="true"
                >
                  verified
                </span>
              </div>

              <div className="bg-surface-container/90 border border-outline rounded-[20px] p-6 flex items-center justify-between gap-4">
                <div>
                  <p className="font-label text-label-sm text-on-surface-variant">
                    Official Govt Scheme Fee
                  </p>
                  <p className="font-mono text-headline-lg text-on-surface tabular-nums">
                    ₹0 Verified
                  </p>
                  <p className="font-body text-body-md text-on-surface-variant">
                    Grounded in .gov.in portals
                  </p>
                </div>
                <span
                  className="material-symbols-outlined text-headline-lg text-primary"
                  aria-hidden="true"
                >
                  account_balance
                </span>
              </div>
            </div>
          </section>

          {/* 5-Model Google AI Architecture Showcase */}
          <section id="models" className="max-w-7xl mx-auto px-8 py-16">
            <div className="max-w-2xl mb-10">
              <h2 className="font-headline text-headline-lg text-on-surface mb-3">
                5-Model Google Gemini AI Pipeline
              </h2>
              <p className="font-body text-body-lg text-on-surface-variant">
                Five specialized models collaborate in real time so elders get calm, accurate
                answers even in noisy bank halls.
              </p>
            </div>

            <div className="grid grid-cols-5 gap-4">
              <article className="bg-surface-container/90 border border-outline rounded-[20px] p-5 flex flex-col gap-3">
                <span className="w-10 h-10 rounded-[16px] bg-primary-container text-primary flex items-center justify-center">
                  <span className="material-symbols-outlined" aria-hidden="true">
                    graphic_eq
                  </span>
                </span>
                <h3 className="font-title text-title-lg text-on-surface">1. Gemini Live</h3>
                <p className="font-body text-body-md text-on-surface-variant">
                  1 FPS video + bidirectional Marathi/Hindi voice with instant Barge-In.
                </p>
              </article>

              <article className="bg-surface-container/90 border border-outline rounded-[20px] p-5 flex flex-col gap-3">
                <span className="w-10 h-10 rounded-[16px] bg-error-container text-error flex items-center justify-center">
                  <span className="material-symbols-outlined" aria-hidden="true">
                    shield
                  </span>
                </span>
                <h3 className="font-title text-title-lg text-on-surface">2. Decision Audit</h3>
                <p className="font-body text-body-md text-on-surface-variant">
                  11-point calibrated risk scoring for 36% penal interest &amp; ECS traps.
                </p>
              </article>

              <article className="bg-surface-container/90 border border-outline rounded-[20px] p-5 flex flex-col gap-3">
                <span className="w-10 h-10 rounded-[16px] bg-tertiary-container text-tertiary flex items-center justify-center">
                  <span className="material-symbols-outlined" aria-hidden="true">
                    edit_note
                  </span>
                </span>
                <h3 className="font-title text-title-lg text-on-surface">3. Nano Banana</h3>
                <p className="font-body text-body-md text-on-surface-variant">
                  Renders royal-blue BLOCK LETTERS inside exact blank paper boxes.
                </p>
              </article>

              <article className="bg-surface-container/90 border border-outline rounded-[20px] p-5 flex flex-col gap-3">
                <span className="w-10 h-10 rounded-[16px] bg-secondary-container text-secondary flex items-center justify-center">
                  <span className="material-symbols-outlined" aria-hidden="true">
                    map
                  </span>
                </span>
                <h3 className="font-title text-title-lg text-on-surface">4. Search + Maps</h3>
                <p className="font-body text-body-md text-on-surface-variant">
                  Verifies ₹0 .gov.in fees and nearest open Maha e-Seva Kendras.
                </p>
              </article>

              <article className="bg-surface-container/90 border border-outline rounded-[20px] p-5 flex flex-col gap-3">
                <span className="w-10 h-10 rounded-[16px] bg-surface-container-low text-on-surface flex items-center justify-center">
                  <span className="material-symbols-outlined" aria-hidden="true">
                    record_voice_over
                  </span>
                </span>
                <h3 className="font-title text-title-lg text-on-surface">5. 3.8 Offline TTS</h3>
                <p className="font-body text-body-md text-on-surface-variant">
                  Generates downloadable Marathi/Hindi WAV audio briefs for offline replay.
                </p>
              </article>
            </div>
          </section>

          {/* 3-Step Visual Walkthrough */}
          <section id="walkthrough" className="bg-surface-linen border-y border-outline py-16">
            <div className="max-w-7xl mx-auto px-8">
              <h2 className="font-headline text-headline-lg text-on-surface mb-10">
                3 Simple Steps for Any Citizen
              </h2>
              <div className="grid grid-cols-3 gap-6">
                <div className="bg-surface-container rounded-[28px] p-6 border border-outline flex flex-col gap-3">
                  <span className="font-mono text-mono-md text-primary">STEP 01</span>
                  <h3 className="font-title text-title-lg text-on-surface">
                    Point Camera &amp; Speak Naturally
                  </h3>
                  <p className="font-body text-body-md text-on-surface-variant">
                    Hold your phone over the form and ask in Marathi, Hindi, or Hinglish: &ldquo;हा
                    फॉर्म सुरक्षित आहे का?&rdquo;
                  </p>
                </div>
                <div className="bg-surface-container rounded-[28px] p-6 border border-outline flex flex-col gap-3">
                  <span className="font-mono text-mono-md text-primary">STEP 02</span>
                  <h3 className="font-title text-title-lg text-on-surface">
                    Spot Traps &amp; View Ghost-Fill
                  </h3>
                  <p className="font-body text-body-md text-on-surface-variant">
                    See red danger boxes on hidden clauses and royal-blue BLOCK LETTERS showing
                    exactly what to write in each box.
                  </p>
                </div>
                <div className="bg-surface-container rounded-[28px] p-6 border border-outline flex flex-col gap-3">
                  <span className="font-mono text-mono-md text-primary">STEP 03</span>
                  <h3 className="font-title text-title-lg text-on-surface">
                    Verify ₹0 Fee &amp; Share Offline
                  </h3>
                  <p className="font-body text-body-md text-on-surface-variant">
                    Carry the right documents to the nearest Maha e-Seva Kendra or send a Zero-PII
                    WhatsApp summary to your family.
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* Interactive Demo Forms & Saved Offline Checklists Hub (#demo & #launch) */}
          <section id="demo" className="max-w-7xl mx-auto px-8 pt-16 pb-4">
            <div id="launch" className="scroll-mt-24">
              <div className="flex items-end justify-between gap-4 mb-8">
                <div>
                  <p className="font-mono text-mono-sm text-primary uppercase mb-1">
                    Instant Browser Testing
                  </p>
                  <h2 className="font-headline text-headline-lg text-on-surface">
                    Try 3 Authentic Indian Sample Forms
                  </h2>
                  <p className="font-body text-body-md text-on-surface-variant mt-1">
                    Launch directly in{" "}
                    <span className="font-semibold text-on-surface">
                      {LANGUAGES[selectedLang].nativeName}
                    </span>{" "}
                    — or switch to your live webcam / smartphone camera anytime.
                  </p>
                </div>
                <Link
                  href={`/scan?lang=${selectedLang}`}
                  className="inline-flex items-center justify-center gap-2 min-h-11 px-5 py-2.5 rounded-full bg-primary-container text-on-primary-container border border-primary/20 font-label text-label-lg hover:bg-primary hover:text-on-primary transition-colors duration-state-change"
                >
                  <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                    videocam
                  </span>
                  <span>Open Live Camera Instead</span>
                </Link>
              </div>

              <div className="grid grid-cols-3 gap-6">
                {DEMO_FORMS.map((form) => {
                  const isTrap = form.id === "predatory-loan";
                  const isScheme = form.id === "ladki-bahin";
                  const badgeClass = isTrap
                    ? "bg-error-container text-on-error-container border-error/25"
                    : isScheme
                      ? "bg-primary-container text-on-primary-container border-primary/25"
                      : "bg-tertiary-container text-on-tertiary-container border-tertiary/25";

                  return (
                    <Link
                      key={form.id}
                      href={`/scan?lang=${selectedLang}&demo=${form.id}`}
                      className="group bg-surface-container border border-outline hover:border-saffron-tangerine rounded-[28px] p-6 flex flex-col justify-between gap-4 transition-all duration-surface-enter hover:-translate-y-0.5 warm-shadow"
                    >
                      <div className="flex flex-col gap-3">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`px-3 py-1 rounded-full border font-mono text-mono-sm ${badgeClass}`}
                          >
                            {form.badge}
                          </span>
                          <span
                            className="material-symbols-outlined text-on-surface-variant group-hover:text-primary transition-colors"
                            aria-hidden="true"
                          >
                            arrow_outward
                          </span>
                        </div>
                        <h3 className="font-title text-title-lg text-on-surface group-hover:text-primary transition-colors">
                          {form.title}
                        </h3>
                        <p className="font-body text-body-md text-on-surface-variant">
                          {form.expectedTrapSummary}
                        </p>
                      </div>
                      <div className="pt-3 border-t border-outline flex items-center justify-between text-primary font-label text-label-lg">
                        <span>Launch in {LANGUAGES[selectedLang].englishName}</span>
                        <span
                          className="material-symbols-outlined text-title-lg"
                          aria-hidden="true"
                        >
                          play_arrow
                        </span>
                      </div>
                    </Link>
                  );
                })}
              </div>

              {recentChecklists.length > 0 && (
                <div className="mt-10 bg-surface-linen border border-outline rounded-[28px] p-6">
                  <div className="flex items-center justify-between gap-2 mb-4">
                    <div className="flex items-center gap-2">
                      <span
                        className="material-symbols-outlined text-secondary text-title-lg"
                        aria-hidden="true"
                      >
                        offline_pin
                      </span>
                      <h3 className="font-title text-title-lg text-on-surface">
                        Saved Offline Checklists
                      </h3>
                    </div>
                    <span className="px-3 py-1 rounded-full bg-secondary-container text-on-secondary-container font-label text-label-sm">
                      Available Without Signal
                    </span>
                  </div>

                  <div className="grid grid-cols-4 gap-4">
                    {recentChecklists.slice(0, 4).map((item) => (
                      <Link
                        key={item.id}
                        href={`/checklist/${item.id}`}
                        className="bg-surface-container border border-outline hover:border-primary rounded-[20px] p-4 flex items-center justify-between gap-3 transition-colors duration-state-change"
                      >
                        <div className="min-w-0">
                          <p className="font-label text-label-lg text-on-surface truncate">
                            {item.documentTitle}
                          </p>
                          <p className="font-body text-label-sm text-on-surface-variant mt-1">
                            {LANGUAGES[item.language]?.nativeName ?? "मराठी"} •{" "}
                            {(item.fields ?? []).length} fields • {(item.riskAlerts ?? []).length}{" "}
                            alerts
                          </p>
                        </div>
                        <span
                          className="material-symbols-outlined text-primary shrink-0"
                          aria-hidden="true"
                        >
                          chevron_right
                        </span>
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* DPDP Zero-PII & Mumbai Cloud Run Trust Section */}
          <section id="trust" className="max-w-7xl mx-auto px-8 py-16">
            <div className="bg-secondary-container/70 border border-secondary/20 rounded-[28px] p-8 flex items-center justify-between gap-8">
              <div className="flex flex-col gap-3 max-w-2xl">
                <div className="inline-flex items-center gap-2 text-secondary">
                  <span className="material-symbols-outlined" aria-hidden="true">
                    security
                  </span>
                  <span className="font-label text-label-lg">
                    DPDP Act Compliant • Mumbai Cloud Run (asia-south1)
                  </span>
                </div>
                <h2 className="font-headline text-headline-lg text-on-surface">
                  Zero-PII Stored. Your Aadhaar &amp; PAN Never Leave Your Device Unmasked.
                </h2>
                <p className="font-body text-body-md text-on-secondary-container">
                  Sensitive 12-digit Aadhaar, PAN, and bank account numbers are masked locally
                  before analysis. Audio briefs and checklists cache cleanly for airplane-mode
                  village access.
                </p>
              </div>
              <Link
                href="/workspace"
                className="inline-flex items-center justify-center gap-2 min-h-11 px-7 py-3.5 rounded-full bg-secondary text-on-secondary font-label text-label-lg shrink-0 shadow-sm hover:opacity-95 transition-opacity"
              >
                <span className="material-symbols-outlined" aria-hidden="true">
                  verified_user
                </span>
                <span>Launch Safe Workspace</span>
              </Link>
            </div>
          </section>
        </main>

        {/* Footer */}
        <footer className="border-t border-outline bg-surface-linen py-8">
          <div className="max-w-7xl mx-auto px-8 flex items-center justify-between gap-4">
            <p className="font-body text-body-md text-on-surface-variant">
              Bhasha-Setu 2.0 (भाषा-सेतू) • Built for 500M+ Indian Citizens
            </p>
            <p className="font-mono text-mono-sm text-on-surface-variant">
              DPDP Zero-PII • Google Gemini Live + Maps Grounded
            </p>
          </div>
        </footer>
      </div>
    </div>
  );
}
