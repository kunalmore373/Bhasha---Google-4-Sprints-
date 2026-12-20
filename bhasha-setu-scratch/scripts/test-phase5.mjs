import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { ServiceWorkerRegistrar } from "../src/components/ServiceWorkerRegistrar.tsx";
import { RiskShieldBanner } from "../src/components/RiskShieldBanner.tsx";
import { LiveCaptionsBar } from "../src/components/LiveCaptionsBar.tsx";
import { GhostFillViewer } from "../src/components/GhostFillViewer.tsx";
import { SubmissionCenterCard, getSafeMapsUrl } from "../src/components/SubmissionCenterCard.tsx";
import {
  OfflineAudioPlayer,
  buildWhatsAppShareMessage,
} from "../src/components/OfflineAudioPlayer.tsx";

const SAMPLE_IMG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";

test("ServiceWorkerRegistrar: renders null cleanly during SSR without touching browser globals", () => {
  const html = renderToStaticMarkup(React.createElement(ServiceWorkerRegistrar));
  assert.equal(html, "");
});

test("RiskShieldBanner: renders idle, auditing, predatory alert, and guards NaN numbers", () => {
  const idleHtml = renderToStaticMarkup(
    React.createElement(RiskShieldBanner, {
      audit: null,
      auditing: false,
      language: "mr",
      onRunAudit: () => {},
    }),
  );
  assert.ok(idleHtml.includes("धोकादायक अटी तपासणी"));

  const loadingHtml = renderToStaticMarkup(
    React.createElement(RiskShieldBanner, {
      audit: null,
      auditing: true,
      language: "hi",
      onRunAudit: () => {},
    }),
  );
  assert.ok(loadingHtml.includes("कागज़ की छिपी शर्तें"));

  const trapHtml = renderToStaticMarkup(
    React.createElement(RiskShieldBanner, {
      audit: {
        documentType: "bank_loan_agreement",
        documentTypeConfidence: 0.96,
        dangerScore: 2.8,
        dangerNormalized: Number.NaN,
        dangerLevel: "predatory_trap",
        dangerConfidence: 0.92,
        signals: [
          {
            key: "has_hidden_auto_debit",
            label: "Auto-Debit",
            localizedLabel: {
              mr: "लपलेला Auto-Debit नियम",
              hi: "छिपा Auto-Debit",
              en: "Pre-checked Auto-Debit",
            },
            probability: 0.91,
            confidence: 0.91,
            severity: "critical",
          },
        ],
        urgentWarning: "थांबा! सही करण्यापूर्वी तपासा: लपलेला Auto-Debit नियम",
        outputTokens: 0,
        latencyMs: 412,
        auditedAt: "2026-12-19T08:00:00.000Z",
      },
      auditing: false,
      language: "mr",
      onRunAudit: () => {},
    }),
  );
  assert.ok(trapHtml.includes("धोका आढळला"));
  assert.ok(trapHtml.includes("थांबा! सही करण्यापूर्वी तपासा"));
  assert.ok(!trapHtml.includes("NaN"));
});

test("LiveCaptionsBar: renders all connection states accurately and slices rolling last 10 entries", () => {
  for (const [state, expectedLabel] of [
    ["connecting", "Connecting Gemini Live 1..."],
    ["reconnecting", "Reconnecting Live Stream..."],
    ["connected", "Listening — speak or interrupt anytime"],
    ["speaking", "Bhasha-Setu is speaking"],
    ["thinking", "Checking rules &amp; details..."],
    ["error", "Voice Stream Disconnected"],
  ]) {
    const html = renderToStaticMarkup(
      React.createElement(LiveCaptionsBar, {
        entries: [],
        connectionState: state,
        bargeInActive: state === "connected",
        language: "mr",
      }),
    );
    assert.ok(html.includes(expectedLabel), `Expected label "${expectedLabel}" for state "${state}"`);
  }

  const twelveEntries = Array.from({ length: 12 }, (_, idx) => ({
    id: `t-${idx + 1}`,
    source: idx % 2 === 0 ? "user" : "model",
    text: `Turn message #${idx + 1}`,
    timestamp: 1000 + idx,
    isFinal: true,
  }));
  const feedHtml = renderToStaticMarkup(
    React.createElement(LiveCaptionsBar, {
      entries: twelveEntries,
      connectionState: "connected",
      bargeInActive: true,
      language: "en",
    }),
  );
  assert.ok(feedHtml.includes("Interrupted cleanly"));
  assert.ok(!feedHtml.includes("Turn message #1<"));
  assert.ok(!feedHtml.includes("Turn message #2<"));
  assert.ok(feedHtml.includes("Turn message #3"));
  assert.ok(feedHtml.includes("Turn message #12"));
});

test("GhostFillViewer: disables generate without image and keeps Refresh errors visible in slider mode", () => {
  const emptyDisabledHtml = renderToStaticMarkup(
    React.createElement(GhostFillViewer, {
      originalImage: null,
      ghostFillImage: null,
      generating: false,
      error: null,
      language: "mr",
      onGenerate: () => {},
    }),
  );
  assert.ok(emptyDisabledHtml.includes("disabled"));

  const sliderWithErrorHtml = renderToStaticMarkup(
    React.createElement(GhostFillViewer, {
      originalImage: SAMPLE_IMG,
      ghostFillImage: SAMPLE_IMG,
      generating: false,
      error: "Quota temporarily exceeded during Refresh",
      language: "en",
      onGenerate: () => {},
    }),
  );
  assert.ok(sliderWithErrorHtml.includes("clip-path:inset(0 28% 0 0)"));
  assert.ok(sliderWithErrorHtml.includes("Quota temporarily exceeded during Refresh"));
});

test("SubmissionCenterCard: returns empty when no data and neutralizes unsafe javascript: URLs", () => {
  const emptyHtml = renderToStaticMarkup(
    React.createElement(SubmissionCenterCard, {
      verification: null,
      fallbackCenter: null,
      language: "mr",
    }),
  );
  assert.equal(emptyHtml, "");

  const unsafeCenter = {
    name: "Pune Citizen Setu",
    address: "Shivajinagar, Pune",
    type: "Maha e-Seva Kendra",
    openStatus: "Open Now",
    mapsUrl: "javascript:alert('xss')",
  };
  const safeUrl = getSafeMapsUrl(unsafeCenter);
  assert.ok(safeUrl.startsWith("https://www.google.com/maps/search/"));

  const cardHtml = renderToStaticMarkup(
    React.createElement(SubmissionCenterCard, {
      verification: {
        schemeOrDocName: "Majhi Ladki Bahin Yojana",
        officialFee: "₹0 मोफत",
        deadline: "सुरू आहे",
        eligibilitySummary: "महाराष्ट्र अधिवास आवश्यक.",
        antiMiddlemanTip: "कोणत्याही दलालाला पैसे देऊ नका.",
        citations: [
          { title: "Bad Link", url: "javascript:evil()" },
          { title: "Official Portal", url: "https://ladakibahin.maharashtra.gov.in" },
        ],
        centers: [unsafeCenter],
      },
      language: "mr",
    }),
  );
  assert.ok(!cardHtml.includes("javascript:"));
  assert.ok(cardHtml.includes("https://ladakibahin.maharashtra.gov.in"));
  assert.ok(cardHtml.includes("Open Now"));
});

test("OfflineAudioPlayer: masks PII while preserving Postal PIN in WhatsApp share and renders audio player", () => {
  const sampleRecord = {
    id: "bs-test-1",
    createdAt: "2026-12-19T08:00:00.000Z",
    language: "mr",
    documentTitle: "Shree Ganesh Loan Form",
    plainSummary: "Applicant Aadhaar 1234 5678 9012, Village PIN: 413102, OTP: 889900",
    riskAlerts: ["36% penal interest & PAN ABCDE1234F check"],
    fields: [],
    requiredDocuments: ["Aadhaar Copy", "Bank Passbook"],
    nearestCenter: {
      name: "Baramati Setu Kendra",
      address: "Baramati PIN: 413102",
      type: "Setu",
      mapsUrl: "https://maps.google.com",
    },
    audioBriefDataUrl: "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEA",
    piiRedactedCount: 0,
  };

  const msg = buildWhatsAppShareMessage(sampleRecord, "https://bhasha-setu.run.app/checklist/bs-test-1");
  assert.ok(!msg.includes("1234 5678 9012"));
  assert.ok(!msg.includes("ABCDE1234F"));
  assert.ok(!msg.includes("889900"));
  assert.ok(msg.includes("XXXX-XXXX-9012"));
  assert.ok(msg.includes("PIN: 413102"));

  const playerHtml = renderToStaticMarkup(
    React.createElement(OfflineAudioPlayer, {
      record: sampleRecord,
      language: "mr",
      generatingAudio: false,
      onGenerateAudio: () => {},
    }),
  );
  assert.ok(playerHtml.includes("Tap play to listen in your language"));
  assert.ok(playerHtml.includes("कुटुंबासोबत WhatsApp वर शेअर करा"));
});
