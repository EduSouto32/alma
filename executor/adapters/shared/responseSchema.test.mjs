import assert from "node:assert/strict";
import { test } from "node:test";
import { invalidResponseReason } from "./responseSchema.mjs";

test("a response in the schema format has no refusal reason", () => {
  assert.equal(invalidResponseReason({ status: "BLOQUEADO", resumo: "r", pendente: "" }), null);
});

test("missing, null, list or text: structured_output is missing", () => {
  for (const value of [undefined, null, [], "x"]) assert.match(invalidResponseReason(value), /structured_output is missing/);
});

test("a status outside the enum and fields that are not text have a reason", () => {
  assert.match(invalidResponseReason({ status: "OK", resumo: "r", pendente: "" }), /invalid status: "OK"/);
  assert.match(invalidResponseReason({ status: "PRONTO", resumo: 1, pendente: "" }), /must be text/);
  assert.match(invalidResponseReason({ status: "PRONTO", resumo: "r" }), /must be text/);
});
