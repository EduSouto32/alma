import assert from "node:assert/strict";
import { test } from "node:test";
import { CallError } from "./callError.mjs";
import { validateCall } from "./validateCall.mjs";

test("accepts only the combinations that exist", () => {
  for (const request of [
    { ia: "gemini", modo: "leitura", pasta: "/p" },
    { ia: "gemini", modo: "implementacao", pasta: "/p" },
    { ia: "opencode", modo: "leitura", pasta: "/p" },
    { ia: "opencode", modo: "publico", pasta: "/p" },
    { ia: "opencode", modo: "publico" },
  ]) assert.doesNotThrow(() => validateCall(request));
});

test("refuses OpenCode implementing, Gemini public, unknown AI or mode, and a missing folder", () => {
  for (const request of [
    { ia: "opencode", modo: "implementacao", pasta: "/p" },
    { ia: "gemini", modo: "publico", pasta: "/p" },
    { ia: "toString", modo: "leitura", pasta: "/p" },
    { ia: undefined, modo: "leitura", pasta: "/p" },
    { ia: "gemini", modo: undefined, pasta: "/p" },
    { ia: "gemini", modo: "leitura" },
    { ia: "opencode", modo: "leitura" },
  ]) assert.throws(() => validateCall(request), CallError, JSON.stringify(request));
});
