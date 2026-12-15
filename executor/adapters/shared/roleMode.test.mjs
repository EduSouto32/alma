import assert from "node:assert/strict";
import { test } from "node:test";
import { roleMode } from "./roleMode.mjs";

test("a role that does not write is reading, and one that writes is implementation", () => {
  assert.equal(roleMode("explore"), "read");
  for (const role of ["front", "mechanical", "rule", "data-tests"]) assert.equal(roleMode(role), "implement");
});

test("an unknown role is an error", () => {
  assert.throws(() => roleMode("nonexistent"), /unknown role/);
});
