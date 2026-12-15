import assert from "node:assert/strict";
import { test } from "node:test";
import { AdapterPromptTooLargeError } from "../shared/adapterErrors.mjs";
import { commandLineSize } from "../shared/commandLineSize.mjs";
import { COMMAND_LINE_CAP } from "../shared/validateLineSize.mjs";
import { PRIVATE_MODEL } from "./privateConfig.mjs";
import { buildArguments } from "./buildArguments.mjs";

const promptBase = 'the prompt; $(x) "q"';

test("builds the exact arguments with --pure, --format json, fixed private model and the prompt in a single argument", () => {
  assert.deepEqual(buildArguments({ prompt: promptBase }), [
    "run",
    "--pure",
    "--format", "json",
    "--print-logs", "--log-level", "ERROR",
    "-m", PRIVATE_MODEL,
    promptBase,
  ]);
});

test("ignores any attempt to pass another model or mode and never uses --auto", () => {
  const args = buildArguments({ prompt: promptBase, modelo: "opencode/nemotron-3.5-super-vl-free", modo: "publico" });
  assert.equal(args[args.indexOf("-m") + 1], PRIVATE_MODEL);
  assert.ok(!args.includes("--auto"));
  assert.ok(!args.includes("opencode/nemotron-3.5-super-vl-free"));
});

test("the line assembled at the exact cap passes; one character more is an AdapterPromptTooLargeError", () => {
  assert.equal(COMMAND_LINE_CAP, 24_000);
  const line = (prompt) =>
    commandLineSize(buildArguments({ prompt: "x" }).map((a, i, list) => (i === list.length - 1 ? prompt : a)));
  const slack = COMMAND_LINE_CAP - line("a") + 1;
  const promptAtCap = "a".repeat(slack);
  assert.equal(line(promptAtCap), COMMAND_LINE_CAP);
  assert.doesNotThrow(() => buildArguments({ prompt: promptAtCap }));
  assert.throws(
    () => buildArguments({ prompt: promptAtCap + "a" }),
    (error) => error instanceof AdapterPromptTooLargeError && error.cli === "opencode" && error.tamanho === COMMAND_LINE_CAP + 1 && error.teto === COMMAND_LINE_CAP,
  );
});

test("a prompt full of quotes counts the escape: at the exact cap it passes, one character more is refused", () => {
  const line = (prompt) =>
    commandLineSize(buildArguments({ prompt: "x" }).map((a, i, list) => (i === list.length - 1 ? prompt : a)));
  const contribution = COMMAND_LINE_CAP - line("a") + 1;
  const quotes = Math.floor((contribution - 2) / 2);
  const promptAtCap = '"'.repeat(quotes) + "a".repeat(contribution - 2 - 2 * quotes);
  assert.equal(line(promptAtCap), COMMAND_LINE_CAP);
  assert.doesNotThrow(() => buildArguments({ prompt: promptAtCap }));
  assert.throws(() => buildArguments({ prompt: promptAtCap + "a" }), AdapterPromptTooLargeError);
});
