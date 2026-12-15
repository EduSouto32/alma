import assert from "node:assert/strict";
import { test } from "node:test";
import { AdapterPromptTooLargeError } from "../shared/adapterErrors.mjs";
import { commandLineSize } from "../shared/commandLineSize.mjs";
import { COMMAND_LINE_CAP } from "../shared/validateLineSize.mjs";
import { PRIVATE_MODEL } from "./privateConfig.mjs";
import { buildArguments } from "./buildArguments.mjs";

const promptBase = 'o prompt; $(x) "q"';

test("monta os argumentos exatos com --pure, --format json, modelo privado fixo e prompt num só argumento", () => {
  assert.deepEqual(buildArguments({ prompt: promptBase }), [
    "run",
    "--pure",
    "--format", "json",
    "--print-logs", "--log-level", "ERROR",
    "-m", PRIVATE_MODEL,
    promptBase,
  ]);
});

test("ignora qualquer tentativa de passar outro modelo ou modo e nunca usa --auto", () => {
  const argumentos = buildArguments({ prompt: promptBase, modelo: "opencode/nemotron-3.5-super-vl-free", modo: "publico" });
  assert.equal(argumentos[argumentos.indexOf("-m") + 1], PRIVATE_MODEL);
  assert.ok(!argumentos.includes("--auto"));
  assert.ok(!argumentos.includes("opencode/nemotron-3.5-super-vl-free"));
});

test("a linha montada no teto exato passa; um caractere a mais é AdapterPromptTooLargeError", () => {
  assert.equal(COMMAND_LINE_CAP, 24_000);
  const linha = (prompt) =>
    commandLineSize(buildArguments({ prompt: "x" }).map((a, i, lista) => (i === lista.length - 1 ? prompt : a)));
  const folga = COMMAND_LINE_CAP - linha("a") + 1;
  const promptNoTeto = "a".repeat(folga);
  assert.equal(linha(promptNoTeto), COMMAND_LINE_CAP);
  assert.doesNotThrow(() => buildArguments({ prompt: promptNoTeto }));
  assert.throws(
    () => buildArguments({ prompt: promptNoTeto + "a" }),
    (erro) => erro instanceof AdapterPromptTooLargeError && erro.cli === "opencode" && erro.tamanho === COMMAND_LINE_CAP + 1 && erro.teto === COMMAND_LINE_CAP,
  );
});

test("prompt cheio de aspas conta o escape: no limite exato passa, um caractere a mais recusa", () => {
  const linha = (prompt) =>
    commandLineSize(buildArguments({ prompt: "x" }).map((a, i, lista) => (i === lista.length - 1 ? prompt : a)));
  const contribuicao = COMMAND_LINE_CAP - linha("a") + 1;
  const aspas = Math.floor((contribuicao - 2) / 2);
  const promptNoTeto = '"'.repeat(aspas) + "a".repeat(contribuicao - 2 - 2 * aspas);
  assert.equal(linha(promptNoTeto), COMMAND_LINE_CAP);
  assert.doesNotThrow(() => buildArguments({ prompt: promptNoTeto }));
  assert.throws(() => buildArguments({ prompt: promptNoTeto + "a" }), AdapterPromptTooLargeError);
});
