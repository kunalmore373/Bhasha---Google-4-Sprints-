"use client";

import { useEffect, useState } from "react";

interface OfflineReadyBannerProps {
  cachedCount: number;
}

export function OfflineReadyBanner({ cachedCount }: OfflineReadyBannerProps) {
  const [isOffline, setIsOffline] = useState(false);
  const [cacheSizeLabel, setCacheSizeLabel] = useState("OFFLINE READY");

  useEffect(() => {
    if (typeof window === "undefined") return;
    const syncOnline = () => setIsOffline(!window.navigator.onLine);
    syncOnline();
    window.addEventListener("online", syncOnline);
    window.addEventListener("offline", syncOnline);

    try {
      const raw = window.localStorage.getItem("bhasha_setu_checklists_v1");
      if (raw) {
        const bytes = new Blob([raw]).size;
        if (bytes >= 1024 * 1024) {
          setCacheSizeLabel(`LOCAL CACHE • ${(bytes / (1024 * 1024)).toFixed(1)} MB CACHED`);
        } else {
          setCacheSizeLabel(`LOCAL CACHE • ${Math.max(1, Math.round(bytes / 1024))} KB CACHED`);
        }
      }
    } catch {
      // Ignore storage access errors
    }

    return () => {
      window.removeEventListener("online", syncOnline);
      window.removeEventListener("offline", syncOnline);
    };
  }, [cachedCount]);

  if (!isOffline && cachedCount === 0) return null;

  return (
    <section
      aria-live="polite"
      className="bg-secondary-container border border-secondary/30 rounded-[28px] p-5 sm:p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
    >
      <div className="flex items-center gap-4">
        <div className="w-12 h-12 rounded-full bg-secondary text-on-secondary flex items-center justify-center shrink-0">
          <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
            airplanemode_active
          </span>
        </div>
        <div>
          <h2 className="font-title text-title-lg text-on-secondary-container">
            {isOffline ? "Airplane / Offline Mode Active" : "Offline Airplane-Mode Ready"}
          </h2>
          <p className="font-devanagari text-devanagari-md text-on-secondary-container">
            इंटरनेट नसतानाही तुमचे {cachedCount > 0 ? cachedCount : "सर्व"} फॉर्म, Ghost-Fill आणि
            मराठी ऑडिओ गाईड उपलब्ध आहेत.
          </p>
        </div>
      </div>
      <span className="px-4 py-2 rounded-full bg-surface-container text-secondary font-mono text-mono-sm shrink-0">
        {cacheSizeLabel}
      </span>
    </section>
  );
}
