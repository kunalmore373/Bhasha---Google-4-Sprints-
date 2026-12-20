import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { LANGUAGES } from "../src/lib/types.ts";
import {
  buildOfflineFallbackFields,
  DEMO_FORMS,
  renderDemoFormToCanvas,
} from "../src/lib/demoForms.ts";
import { buildLiveSystemInstruction, LIVE_FUNCTION_TOOLS } from "../src/lib/systemPrompts.ts";
import HomePage from "../src/app/page.tsx";
import WorkspacePage from "../src/app/workspace/page.tsx";
import { OfflineReadyBanner } from "../src/components/OfflineReadyBanner.tsx";

test("Phase 6: Stitch Landing Page (HomePage) SSR-renders both Mobile PWA and Desktop Web views cleanly", () => {
  const html = renderToStaticMarkup(React.createElement(HomePage));
  // Mobile PWA view assertions (< md)
  assert.ok(html.includes("Zero-PII • Works on ₹8,000 Phones"));
  assert.ok(html.includes("Spot hidden loan traps &amp; fill forms in your language."));
  assert.ok(html.includes("3 TRAPS"));
  assert.ok(html.includes("Try 1-Tap Demo Forms"));
  assert.ok(html.includes("Personal Loan Trap"));
  assert.ok(html.includes("Ladki Bahin Yojana"));
  // Desktop Web view assertions (>= md)
  assert.ok(html.includes("Never sign a hidden loan trap or pay a ₹500 middleman again."));
  assert.ok(html.includes("Interactive Ghost-Fill Preview"));
  assert.ok(html.includes("SURYA MICROFINANCE LTD."));
  assert.ok(html.includes("5-Model Google Gemini AI Pipeline"));
  assert.ok(html.includes("/scan?lang=mr"));
  assert.ok(html.includes("/workspace"));
  assert.ok(html.includes("demo=predatory-loan"));
});

test("Phase 6: Stitch Workspace Launcher & History Hub (WorkspacePage) SSR-renders all sections and links", () => {
  const html = renderToStaticMarkup(React.createElement(WorkspacePage));
  assert.ok(html.includes("कार्यक्षेत्र"));
  assert.ok(html.includes("Offline Ready (0 Cached)"));
  assert.ok(html.includes("Zero-PII Mode"));
  assert.ok(html.includes("What language would you like to speak?"));
  assert.ok(html.includes("मराठी (Marathi)"));
  assert.ok(html.includes("हिन्दी (Hindi)"));
  assert.ok(html.includes("English / Hinglish"));
  assert.ok(html.includes("Launch Live Camera / Webcam"));
  assert.ok(html.includes("Upload Form Photo"));
  assert.ok(html.includes("Predatory Personal Loan Trap"));
  assert.ok(html.includes("Majhi Ladki Bahin Yojana"));
  assert.ok(html.includes("Bank Re-KYC &amp; PAN Update"));
  assert.ok(html.includes("Saved Offline Checklists"));
  assert.ok(html.includes("/scan?lang=mr"));
  assert.ok(html.includes("demo=predatory-loan"));
  assert.ok(html.includes("demo=ladki-bahin"));
  assert.ok(html.includes("demo=bank-kyc"));
});

test("Phase 6: OfflineReadyBanner hides when 0 cached online and renders Devanagari ready banner when cached", () => {
  const emptyHtml = renderToStaticMarkup(React.createElement(OfflineReadyBanner, { cachedCount: 0 }));
  assert.equal(emptyHtml, "");

  const cachedHtml = renderToStaticMarkup(React.createElement(OfflineReadyBanner, { cachedCount: 3 }));
  assert.ok(cachedHtml.includes("Offline Airplane-Mode Ready"));
  assert.ok(cachedHtml.includes("इंटरनेट नसतानाही तुमचे 3 फॉर्म"));
  assert.ok(cachedHtml.includes("OFFLINE READY"));
});

test("Phase 6: buildOfflineFallbackFields populates rich Demo Form values when offline or unconfigured", () => {
  const loanDemo = DEMO_FORMS.find((d) => d.id === "predatory-loan");
  assert.ok(loanDemo);

  const mrFields = buildOfflineFallbackFields(loanDemo, "mr");
  assert.equal(mrFields.length, 4);
  assert.equal(mrFields[0].suggestedValue, "RAMESH SHANKAR PATIL");
  assert.equal(mrFields[1].suggestedValue, "BARAMATI, PUNE 413102");
  assert.ok(mrFields[0].guidance.includes("CAPITAL LETTERS"));

  const genericFields = buildOfflineFallbackFields(undefined, "hi");
  assert.equal(genericFields.length, 3);
  assert.ok(genericFields[0].label.includes("APPLICANT FULL NAME"));
  assert.ok(genericFields[2].label.includes("SIGNATURE"));
});

test("Phase 6: renderDemoFormToCanvas draws all 3 Indian sample forms without runtime errors", () => {
  for (const form of DEMO_FORMS) {
    const ops = [];
    const mockCtx = {
      fillStyle: "",
      strokeStyle: "",
      lineWidth: 0,
      font: "",
      fillRect: (...args) => ops.push(["fillRect", ...args]),
      strokeRect: (...args) => ops.push(["strokeRect", ...args]),
      fillText: (txt) => ops.push(["fillText", txt]),
    };
    const mockCanvas = {
      width: 0,
      height: 0,
      getContext: (type) => (type === "2d" ? mockCtx : null),
    };

    renderDemoFormToCanvas(mockCanvas, form.id);
    assert.equal(mockCanvas.width, 900);
    assert.equal(mockCanvas.height, 1220);
    assert.ok(ops.length > 25, `Expected >25 canvas draw ops for ${form.id}, got ${ops.length}`);
  }
});

test("Phase 6: LANGUAGES and systemPrompts cover all 3 vernacular locales and required Live tools", () => {
  for (const code of ["mr", "hi", "en"]) {
    assert.ok(LANGUAGES[code].nativeName);
    assert.ok(LANGUAGES[code].bcp47.endsWith("-IN"));
    const prompt = buildLiveSystemInstruction(code);
    assert.ok(prompt.includes("[TRAP SHIELD ALERT]"));
    assert.ok(prompt.includes("find_submission_center"));
    assert.ok(prompt.includes("generate_form_checklist"));
  }

  const toolNames = LIVE_FUNCTION_TOOLS.map((t) => ("name" in t ? t.name : t.type));
  assert.deepEqual(toolNames, [
    "find_submission_center",
    "generate_form_checklist",
    "google_search",
  ]);
});
