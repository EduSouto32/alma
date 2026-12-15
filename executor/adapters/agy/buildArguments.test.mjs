import assert from "node:assert/strict";
import { test } from "node:test";
import { AdapterPromptTooLargeError } from "../shared/adapterErrors.mjs";
import { commandLineSize } from "../shared/commandLineSize.mjs";
import { COMMAND_LINE_CAP } from "../shared/validateLineSize.mjs";
import { buildArguments } from "./buildArguments.mjs";

const base = { prompt: "o prompt; $(x) \"q\"", arquivoDoEsquema: "esquema.json" };

test("leitura usa o Hydrogen e --mode plan, com sandbox, json e esquema", () => {
  assert.deepEqual(buildArguments({ ...base, modo: "leitura" }), [
    "-p", base.prompt, "--model", "gemini-4-hydrogen-high", "--mode", "plan", "--sandbox", "--dangerously-skip-permissions",
    "--output-format", "json", "--json-schema", "esquema.json",
  ]);
});

test("implementação usa o Neon e --mode accept-edits", () => {
  const argumentos = buildArguments({ ...base, modo: "implementacao" });
  assert.equal(argumentos[argumentos.indexOf("--model") + 1], "gemini-4-neon-high");
  assert.equal(argumentos[argumentos.indexOf("--mode") + 1], "accept-edits");
});

test("sempre com --sandbox, nunca --mode auto, e o prompt vai inteiro num só argumento", () => {
  for (const modo of ["leitura", "implementacao"]) {
    const argumentos = buildArguments({ ...base, modo });
    assert.ok(argumentos.includes("--sandbox"));
    assert.ok(!argumentos.includes("auto"));
    assert.equal(argumentos[argumentos.indexOf("-p") + 1], base.prompt);
  }
});

test("modo desconhecido é erro", () => {
  assert.throws(() => buildArguments({ ...base, modo: "auto" }), /modo desconhecido/);
});

test("a linha montada no teto exato passa; um caractere a mais é AdapterPromptTooLargeError", () => {
  assert.equal(COMMAND_LINE_CAP, 24_000);
  const linha = (prompt) => commandLineSize(buildArguments({ ...base, modo: "leitura", prompt: "x" }).map((a, i) => (i === 1 ? prompt : a)));
  const folga = COMMAND_LINE_CAP - linha("a") + 1; // o que o prompt pode ocupar na linha
  const promptNoTeto = "a".repeat(folga);
  assert.equal(linha(promptNoTeto), COMMAND_LINE_CAP);
  assert.doesNotThrow(() => buildArguments({ ...base, modo: "leitura", prompt: promptNoTeto }));
  assert.throws(
    () => buildArguments({ ...base, modo: "leitura", prompt: promptNoTeto + "a" }),
    (erro) => erro instanceof AdapterPromptTooLargeError && erro.tamanho === COMMAND_LINE_CAP + 1 && erro.teto === COMMAND_LINE_CAP,
  );
});

test("prompt cheio de aspas conta o escape: no limite exato passa, um caractere a mais recusa", () => {
  const linha = (prompt) => commandLineSize(buildArguments({ ...base, modo: "leitura", prompt: "x" }).map((a, i) => (i === 1 ? prompt : a)));
  const contribuicao = COMMAND_LINE_CAP - linha("a") + 1; // 2 por aspa mais 2 das aspas que cercam
  const aspas = Math.floor((contribuicao - 2) / 2);
  const promptNoTeto = '"'.repeat(aspas) + "a".repeat(contribuicao - 2 - 2 * aspas);
  assert.equal(linha(promptNoTeto), COMMAND_LINE_CAP);
  assert.doesNotThrow(() => buildArguments({ ...base, modo: "leitura", prompt: promptNoTeto }));
  assert.throws(() => buildArguments({ ...base, modo: "leitura", prompt: promptNoTeto + "a" }), AdapterPromptTooLargeError);
});

test("só o tamanho do prompt não basta: 13 mil aspas têm 13 mil caracteres e estouram a linha", () => {
  assert.throws(() => buildArguments({ ...base, modo: "leitura", prompt: '"'.repeat(13_000) }), AdapterPromptTooLargeError);
  assert.doesNotThrow(() => buildArguments({ ...base, modo: "leitura", prompt: "a".repeat(13_000) }));
});
