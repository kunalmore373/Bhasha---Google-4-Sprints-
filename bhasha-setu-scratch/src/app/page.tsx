"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Camera,
  ShieldCheck,
  Sparkles,
  FileCheck2,
  Lock,
  ArrowRight,
  Wand2,
  Volume2,
  Clock,
} from "lucide-react";
import { LANGUAGES, type FormChecklistRecord, type LanguageCode } from "@/lib/types";
import { listRecentChecklists } from "@/lib/firebase";

const LANGUAGE_ORDER: LanguageCode[] = ["mr", "hi", "en"];
const LANG_STORAGE_KEY = "bhasha_setu_lang";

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
  const router = useRouter();
  const [selectedLang, setSelectedLang] = useState<LanguageCode>("mr");
  const [recentChecklists, setRecentChecklists] = useState<FormChecklistRecord[]>([]);

  useEffect(() => {
    const savedLang = readSavedLanguage();
    if (savedLang) {
      setSelectedLang(savedLang);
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

  const handleSelectLanguage = (code: LanguageCode) => {
    setSelectedLang(code);
    writeSavedLanguage(code);
  };

  const handleStartLive = () => {
    writeSavedLanguage(selectedLang);
    router.push(`/scan?lang=${selectedLang}`);
  };

  const handleStartDemoLoan = () => {
    writeSavedLanguage(selectedLang);
    router.push(`/scan?lang=${selectedLang}&demo=predatory-loan`);
  };

  const activeLang = LANGUAGES[selectedLang];

  return (
    <main className="relative min-h-dvh overflow-hidden bg-[#090D16] px-4 py-6 pb-12">
      <div className="pointer-events-none absolute -top-28 left-1/2 h-80 w-80 -translate-x-1/2 rounded-full bg-orange-500/20 blur-[110px]" />
      <div className="pointer-events-none absolute bottom-0 right-0 h-72 w-72 rounded-full bg-emerald-500/15 blur-[120px]" />

      <div className="relative mx-auto max-w-md space-y-6">
        <header className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-orange-500 via-amber-500 to-teal-600 shadow-lg shadow-orange-500/25">
              <span className="text-lg font-black text-white tracking-tight">भा</span>
            </div>
            <div>
              <h1 className="text-lg font-extrabold tracking-tight text-white">
                Bhasha-Setu <span className="text-orange-400">2.0</span>
              </h1>
              <p className="text-[11px] font-medium text-slate-400">
                Vernacular Paperwork Guardian • AI for India
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-400/30 px-2.5 py-1 text-[10px] font-bold text-emerald-300">
            <Lock className="h-3 w-3" />
            Zero-PII
          </span>
        </header>

        <section className="rounded-3xl bg-gradient-to-b from-slate-900/95 to-slate-950/95 border border-white/10 p-5 shadow-2xl space-y-4">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-orange-500/15 border border-orange-400/30 px-3 py-1 text-[11px] font-bold text-orange-300">
            <Sparkles className="h-3.5 w-3.5" />
            Gemini Live 1 • Decision 2 • Nano Banana 3
          </div>

          <div className="space-y-1.5">
            <h2 className="text-2xl font-extrabold leading-tight text-white">
              {selectedLang === "mr"
                ? "कोणताही इंग्रजी फॉर्म मराठीत समजून घ्या आणि अचूक भरा."
                : selectedLang === "hi"
                  ? "कोई भी अंग्रेज़ी फॉर्म हिन्दी में समझें और सही-सही भरें।"
                  : "Understand & fill any English paper form by simply speaking."}
            </h2>
            <p className="text-xs text-slate-300 leading-relaxed">{activeLang.tagline}</p>
          </div>

          <div className="grid grid-cols-3 gap-2 pt-1">
            <div className="rounded-2xl bg-white/5 border border-white/10 p-2.5 text-center">
              <Volume2 className="mx-auto h-4 w-4 text-orange-400 mb-1" />
              <p className="text-[10px] font-bold text-white">Live Voice</p>
              <p className="text-[9px] text-slate-400">Natural Barge-In</p>
            </div>
            <div className="rounded-2xl bg-white/5 border border-white/10 p-2.5 text-center">
              <ShieldCheck className="mx-auto h-4 w-4 text-red-400 mb-1" />
              <p className="text-[10px] font-bold text-white">Trap Shield</p>
              <p className="text-[9px] text-slate-400">Hidden Fee Alert</p>
            </div>
            <div className="rounded-2xl bg-white/5 border border-white/10 p-2.5 text-center">
              <Wand2 className="mx-auto h-4 w-4 text-emerald-400 mb-1" />
              <p className="text-[10px] font-bold text-white">Ghost-Fill</p>
              <p className="text-[9px] text-slate-400">Visual Copy Guide</p>
            </div>
          </div>
        </section>

        <section className="space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <label className="text-xs font-bold uppercase tracking-wider text-slate-400">
              1. Choose Your Spoken Language
            </label>
            <span className="text-[11px] text-orange-300 font-semibold">Zero Typing</span>
          </div>

          <div className="grid grid-cols-1 gap-2.5">
            {LANGUAGE_ORDER.map((code) => {
              const lang = LANGUAGES[code];
              const isSelected = selectedLang === code;
              return (
                <button
                  key={code}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => handleSelectLanguage(code)}
                  className={`w-full flex items-center justify-between rounded-2xl border p-4 text-left transition-all active:scale-[0.99] ${
                    isSelected
                      ? "bg-orange-500/15 border-orange-400 shadow-lg shadow-orange-500/15"
                      : "bg-slate-900/80 border-white/10 hover:border-white/25"
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-lg font-extrabold text-white">{lang.nativeName}</span>
                      <span className="text-xs font-medium text-slate-400">{lang.englishName}</span>
                    </div>
                    <p className="mt-1 text-xs text-slate-300 italic">
                      &ldquo;{lang.sampleGreeting}&rdquo;
                    </p>
                  </div>
                  <div
                    className={`flex h-6 w-6 items-center justify-center rounded-full border-2 ${
                      isSelected
                        ? "border-orange-400 bg-orange-500 text-slate-950"
                        : "border-slate-600"
                    }`}
                  >
                    {isSelected && <div className="h-2.5 w-2.5 rounded-full bg-slate-950" />}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        <section className="space-y-2.5 pt-1">
          <button
            type="button"
            onClick={handleStartLive}
            className="w-full flex items-center justify-center gap-2.5 rounded-2xl bg-gradient-to-r from-orange-500 via-amber-500 to-orange-500 px-6 py-4 text-base font-extrabold text-slate-950 shadow-xl shadow-orange-500/30 transition hover:brightness-110 active:scale-[0.98]"
          >
            <Camera className="h-5 w-5" />
            {activeLang.startCta}
            <ArrowRight className="h-5 w-5" />
          </button>

          <button
            type="button"
            onClick={handleStartDemoLoan}
            className="w-full flex items-center justify-center gap-2 rounded-2xl bg-slate-900 border border-white/15 px-4 py-3 text-xs font-bold text-slate-200 transition hover:bg-slate-800"
          >
            <Sparkles className="h-4 w-4 text-amber-400" />
            {selectedLang === "mr"
              ? "डेमो फॉर्मसह तात्काळ तपासा (Predatory Loan Trap Demo)"
              : selectedLang === "hi"
                ? "डेमो फॉर्म के साथ तुरंत आज़माएं (Predatory Loan Trap Demo)"
                : "Try Instant Judge Demo (Predatory Loan Form with Hidden Traps)"}
          </button>
        </section>

        {recentChecklists.length > 0 && (
          <section className="space-y-2.5 pt-2">
            <div className="flex items-center justify-between px-1">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 inline-flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5" />
                Saved Offline Checklists
              </h3>
              <span className="text-[10px] text-emerald-400 font-semibold">
                Available Offline
              </span>
            </div>

            <div className="space-y-2">
              {recentChecklists.slice(0, 4).map((item) => (
                <Link
                  key={item.id}
                  href={`/checklist/${item.id}`}
                  className="flex items-center justify-between gap-3 rounded-2xl bg-slate-900/80 border border-white/10 px-4 py-3 hover:border-orange-400/50 transition"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-orange-500/15 text-orange-300">
                      <FileCheck2 className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-white truncate">{item.documentTitle}</p>
                      <p className="text-[11px] text-slate-400">
                        {LANGUAGES[item.language]?.nativeName ?? "मराठी"} •{" "}
                        {(item.fields ?? []).length} fields • {(item.riskAlerts ?? []).length} alerts
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 shrink-0 text-slate-400" />
                </Link>
              ))}
            </div>
          </section>
        )}

        <footer className="rounded-2xl bg-slate-900/50 border border-white/5 px-4 py-3 text-center text-[11px] text-slate-400 space-y-1">
          <p className="font-semibold text-slate-300">
            🔒 Ephemeral Camera Processing • Zero Aadhaar / CVV Stored
          </p>
          <p>Powered 100% by Google Cloud (Mumbai) &amp; Gemini 4 / Live / Decision 2 / Nano Banana 3</p>
        </footer>
      </div>
    </main>
  );
}
