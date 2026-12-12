import assert from "node:assert/strict";
import { test } from "node:test";
import { decisaoDaSaidaDaCota } from "./decisaoDaSaidaDaCota.mjs";
import { ErroDeExecucao } from "./erroDeExecucao.mjs";

test("lê a decisão da linha 'Decisão:' da saída do cota.mjs", () => {
  const saida = "Claude (default): 5h 10%, semana 20%\nGemini: 5h 90%, semana 5%\nDecisão: gemini-no-limite — poupe o Gemini.\n";
  assert.equal(decisaoDaSaidaDaCota(saida), "gemini-no-limite");
});

test("saída sem decisão conhecida vira erro, nunca 'normal' por omissão", () => {
  assert.throws(() => decisaoDaSaidaDaCota(""), ErroDeExecucao);
  assert.throws(() => decisaoDaSaidaDaCota("Decisão: outra-coisa"), ErroDeExecucao);
});
