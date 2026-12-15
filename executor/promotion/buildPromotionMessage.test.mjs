import assert from "node:assert/strict";
import { test } from "node:test";
import { buildPromotionMessage } from "./buildPromotionMessage.mjs";

test("the message has the goal on the first line and one line per part", () => {
  const message = buildPromotionMessage({ id: "e1", objective: "  Do X.  ", parts: [{ id: "a", role: "front" }, { id: "b", role: "mechanical" }] });
  assert.equal(message, "Do X.\n\nParts of execution e1:\n- a (front)\n- b (mechanical)\n");
});
