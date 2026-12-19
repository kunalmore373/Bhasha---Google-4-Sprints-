import test from "node:test";
import assert from "node:assert/strict";

import { LANGUAGES } from "../src/lib/types.ts";
import {
  buildOfflineFallbackFields,
  DEMO_FORMS,
  renderDemoFormToCanvas,
} from "../src/lib/demoForms.ts";
import { buildLiveSystemInstruction, LIVE_FUNCTION_TOOLS } from "../src/lib/systemPrompts.ts";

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
