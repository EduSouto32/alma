import assert from "node:assert/strict";
import { test } from "node:test";
import { invalidResponseReason } from "./responseSchema.mjs";

test("a response in the schema format has no refusal reason", () => {
  assert.equal(invalidResponseReason({ status: "BLOCKED", summary: "r", pending: "" }), null);
});

test("missing, null, list or text: structured_output is missing", () => {
  for (const value of [undefined, null, [], "x"]) assert.match(invalidResponseReason(value), /structured_output is missing/);
});

test("a status outside the enum and fields that are not text have a reason", () => {
  assert.match(invalidResponseReason({ status: "OK", summary: "r", pending: "" }), /invalid status: "OK"/);
  assert.match(invalidResponseReason({ status: "DONE", summary: 1, pending: "" }), /must be text/);
  assert.match(invalidResponseReason({ status: "DONE", summary: "r" }), /must be text/);
});
