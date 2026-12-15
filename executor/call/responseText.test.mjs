import assert from "node:assert/strict";
import { test } from "node:test";
import { responseText } from "./responseText.mjs";

const base = { ia: "gemini", mode: "read", status: "DONE", summary: "It is in a.mjs:3.", pending: "", logFile: "/t/logFile.log", files: "" };

test("carries the response and the four lines, with nothing where it is empty", () => {
  assert.equal(responseText(base), [
    "It is in a.mjs:3.", "", "STATUS: DONE", "FILES: none", "VERIFICATION: gemini (read) | /t/logFile.log", "PENDING: none",
  ].join("\n"));
});

test("a failure without a response starts with STATUS and states the reason", () => {
  const text = responseText({ ...base, status: "BLOCKED", summary: "", pending: "passed do timeout", files: "a.mjs" });
  assert.match(text, /^STATUS: BLOCKED\nFILES: a\.mjs\n/);
  assert.match(text, /PENDING: passed do timeout$/);
});
