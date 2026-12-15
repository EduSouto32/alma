import assert from "node:assert/strict";
import { test } from "node:test";
import { commandLineSize } from "./commandLineSize.mjs";
import { COMMAND_LINE_CAP, validateLineSize } from "./validateLineSize.mjs";

test("a line at the exact cap passes; one extra character is an error with the CLI, the size and the cap", () => {
  const slack = COMMAND_LINE_CAP - commandLineSize(["a"]);
  const atCap = ["a".repeat(1 + slack)];
  assert.equal(commandLineSize(atCap), COMMAND_LINE_CAP);
  assert.doesNotThrow(() => validateLineSize("claude", atCap));
  assert.throws(
    () => validateLineSize("claude", [atCap[0] + "a"]),
    (e) => e.cli === "claude" && e.tamanho === COMMAND_LINE_CAP + 1 && e.teto === COMMAND_LINE_CAP && /claude/.test(e.message),
  );
});

test("quotes double the cost: a few quotes in a large argument blow past the cap", () => {
  assert.throws(() => validateLineSize("agy", ['"'.repeat(13_000)]), /limit/);
});
