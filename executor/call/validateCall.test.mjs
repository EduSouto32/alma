import assert from "node:assert/strict";
import { test } from "node:test";
import { CallError } from "./callError.mjs";
import { validateCall } from "./validateCall.mjs";

test("accepts only the combinations that exist", () => {
  for (const request of [
    { ia: "gemini", mode: "read", folder: "/p" },
    { ia: "gemini", mode: "implement", folder: "/p" },
    { ia: "opencode", mode: "read", folder: "/p" },
    { ia: "opencode", mode: "public", folder: "/p" },
    { ia: "opencode", mode: "public" },
  ]) assert.doesNotThrow(() => validateCall(request));
});

test("refuses OpenCode implementing, Gemini public, unknown AI or mode, and a missing folder", () => {
  for (const request of [
    { ia: "opencode", mode: "implement", folder: "/p" },
    { ia: "gemini", mode: "public", folder: "/p" },
    { ia: "toString", mode: "read", folder: "/p" },
    { ia: undefined, mode: "read", folder: "/p" },
    { ia: "gemini", mode: undefined, folder: "/p" },
    { ia: "gemini", mode: "read" },
    { ia: "opencode", mode: "read" },
  ]) assert.throws(() => validateCall(request), CallError, JSON.stringify(request));
});
