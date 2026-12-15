import assert from "node:assert/strict";
import { test } from "node:test";
import { commandLineSize } from "./commandLineSize.mjs";
import { COMMAND_LINE_CAP, validateLineSize } from "./validateLineSize.mjs";

test("a linha no teto exato passa; um caractere a mais é erro com o CLI, o tamanho e o teto", () => {
  const folga = COMMAND_LINE_CAP - commandLineSize(["a"]);
  const noTeto = ["a".repeat(1 + folga)];
  assert.equal(commandLineSize(noTeto), COMMAND_LINE_CAP);
  assert.doesNotThrow(() => validateLineSize("claude", noTeto));
  assert.throws(
    () => validateLineSize("claude", [noTeto[0] + "a"]),
    (e) => e.cli === "claude" && e.tamanho === COMMAND_LINE_CAP + 1 && e.teto === COMMAND_LINE_CAP && /claude/.test(e.message),
  );
});

test("aspas dobram o custo: poucas aspas num argumento grande estouram o teto", () => {
  assert.throws(() => validateLineSize("agy", ['"'.repeat(13_000)]), /teto/);
});
