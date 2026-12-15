import assert from "node:assert/strict";
import { test } from "node:test";
import { AGY_MODE } from "./agyModes.mjs";

test("no mode uses --mode auto", () => {
  assert.deepEqual(Object.values(AGY_MODE).sort(), ["accept-edits", "plan"]);
});
