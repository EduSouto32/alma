import assert from "node:assert/strict";
import { test } from "node:test";
import { ErroDePromptGrandeDemaisDoAdaptador } from "../shared/errosDoAdaptador.mjs";
import { tamanhoDaLinhaDeComando } from "../shared/tamanhoDaLinhaDeComando.mjs";
import { TETO_DA_LINHA_DE_COMANDO } from "../shared/validarTamanhoDaLinha.mjs";
import { MODELO_PRIVADO } from "./configuracaoPrivada.mjs";
import { montarArgumentos } from "./montarArgumentos.mjs";

const promptBase = 'o prompt; $(x) "q"';

test("monta os argumentos exatos com --pure, --format json, modelo privado fixo e prompt num só argumento", () => {
  assert.deepEqual(montarArgumentos({ prompt: promptBase }), [
    "run",
    "--pure",
    "--format", "json",
    "--print-logs", "--log-level", "ERROR",
    "-m", MODELO_PRIVADO,
    promptBase,
  ]);
});

test("ignora qualquer tentativa de passar outro modelo ou modo e nunca usa --auto", () => {
  const argumentos = montarArgumentos({ prompt: promptBase, modelo: "opencode/nemotron-3.5-super-vl-free", modo: "publico" });
  assert.equal(argumentos[argumentos.indexOf("-m") + 1], MODELO_PRIVADO);
  assert.ok(!argumentos.includes("--auto"));
  assert.ok(!argumentos.includes("opencode/nemotron-3.5-super-vl-free"));
});

test("a linha montada no teto exato passa; um caractere a mais é ErroDePromptGrandeDemaisDoAdaptador", () => {
  assert.equal(TETO_DA_LINHA_DE_COMANDO, 24_000);
  const linha = (prompt) =>
    tamanhoDaLinhaDeComando(montarArgumentos({ prompt: "x" }).map((a, i, lista) => (i === lista.length - 1 ? prompt : a)));
  const folga = TETO_DA_LINHA_DE_COMANDO - linha("a") + 1;
  const promptNoTeto = "a".repeat(folga);
  assert.equal(linha(promptNoTeto), TETO_DA_LINHA_DE_COMANDO);
  assert.doesNotThrow(() => montarArgumentos({ prompt: promptNoTeto }));
  assert.throws(
    () => montarArgumentos({ prompt: promptNoTeto + "a" }),
    (erro) => erro instanceof ErroDePromptGrandeDemaisDoAdaptador && erro.cli === "opencode" && erro.tamanho === TETO_DA_LINHA_DE_COMANDO + 1 && erro.teto === TETO_DA_LINHA_DE_COMANDO,
  );
});

test("prompt cheio de aspas conta o escape: no limite exato passa, um caractere a mais recusa", () => {
  const linha = (prompt) =>
    tamanhoDaLinhaDeComando(montarArgumentos({ prompt: "x" }).map((a, i, lista) => (i === lista.length - 1 ? prompt : a)));
  const contribuicao = TETO_DA_LINHA_DE_COMANDO - linha("a") + 1;
  const aspas = Math.floor((contribuicao - 2) / 2);
  const promptNoTeto = '"'.repeat(aspas) + "a".repeat(contribuicao - 2 - 2 * aspas);
  assert.equal(linha(promptNoTeto), TETO_DA_LINHA_DE_COMANDO);
  assert.doesNotThrow(() => montarArgumentos({ prompt: promptNoTeto }));
  assert.throws(() => montarArgumentos({ prompt: promptNoTeto + "a" }), ErroDePromptGrandeDemaisDoAdaptador);
});
