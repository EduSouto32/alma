import assert from "node:assert/strict";
import { test } from "node:test";
import { AdapterPromptTooLargeError } from "../shared/adapterErrors.mjs";
import { commandLineSize } from "../shared/commandLineSize.mjs";
import { COMMAND_LINE_CAP } from "../shared/validateLineSize.mjs";
import { buildArguments } from "./buildArguments.mjs";

const base = { prompt: "the prompt; $(x) \"q\"", arquivoDoEsquema: "esquema.json" };

test("reading uses Hydrogen and --mode plan, with sandbox, json and schema", () => {
  assert.deepEqual(buildArguments({ ...base, modo: "leitura" }), [
    "-p", base.prompt, "--model", "gemini-4-hydrogen-high", "--mode", "plan", "--sandbox", "--dangerously-skip-permissions",
    "--output-format", "json", "--json-schema", "esquema.json",
  ]);
});

test("implementation uses Neon and --mode accept-edits", () => {
  const args = buildArguments({ ...base, modo: "implementacao" });
  assert.equal(args[args.indexOf("--model") + 1], "gemini-4-neon-high");
  assert.equal(args[args.indexOf("--mode") + 1], "accept-edits");
});

test("always with --sandbox, never --mode auto, and the prompt goes whole in a single argument", () => {
  for (const modo of ["leitura", "implementacao"]) {
    const args = buildArguments({ ...base, modo });
    assert.ok(args.includes("--sandbox"));
    assert.ok(!args.includes("auto"));
    assert.equal(args[args.indexOf("-p") + 1], base.prompt);
  }
});

test("an unknown mode is an error", () => {
  assert.throws(() => buildArguments({ ...base, modo: "auto" }), /unknown mode/);
});

test("the line assembled at the exact cap passes; one character more is an AdapterPromptTooLargeError", () => {
  assert.equal(COMMAND_LINE_CAP, 24_000);
  const line = (prompt) => commandLineSize(buildArguments({ ...base, modo: "leitura", prompt: "x" }).map((a, i) => (i === 1 ? prompt : a)));
  const slack = COMMAND_LINE_CAP - line("a") + 1; // what the prompt can take up on the line
  const promptAtCap = "a".repeat(slack);
  assert.equal(line(promptAtCap), COMMAND_LINE_CAP);
  assert.doesNotThrow(() => buildArguments({ ...base, modo: "leitura", prompt: promptAtCap }));
  assert.throws(
    () => buildArguments({ ...base, modo: "leitura", prompt: promptAtCap + "a" }),
    (error) => error instanceof AdapterPromptTooLargeError && error.tamanho === COMMAND_LINE_CAP + 1 && error.teto === COMMAND_LINE_CAP,
  );
});

test("a prompt full of quotes counts the escape: at the exact cap it passes, one character more is refused", () => {
  const line = (prompt) => commandLineSize(buildArguments({ ...base, modo: "leitura", prompt: "x" }).map((a, i) => (i === 1 ? prompt : a)));
  const contribution = COMMAND_LINE_CAP - line("a") + 1; // 2 per quote plus 2 from the surrounding quotes
  const quotes = Math.floor((contribution - 2) / 2);
  const promptAtCap = '"'.repeat(quotes) + "a".repeat(contribution - 2 - 2 * quotes);
  assert.equal(line(promptAtCap), COMMAND_LINE_CAP);
  assert.doesNotThrow(() => buildArguments({ ...base, modo: "leitura", prompt: promptAtCap }));
  assert.throws(() => buildArguments({ ...base, modo: "leitura", prompt: promptAtCap + "a" }), AdapterPromptTooLargeError);
});

test("the prompt size alone is not enough: 13 thousand quotes have 13 thousand characters and blow the line", () => {
  assert.throws(() => buildArguments({ ...base, modo: "leitura", prompt: '"'.repeat(13_000) }), AdapterPromptTooLargeError);
  assert.doesNotThrow(() => buildArguments({ ...base, modo: "leitura", prompt: "a".repeat(13_000) }));
});
