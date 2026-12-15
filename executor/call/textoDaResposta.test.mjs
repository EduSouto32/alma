import assert from "node:assert/strict";
import { test } from "node:test";
import { textoDaResposta } from "./textoDaResposta.mjs";

const base = { ia: "gemini", modo: "leitura", status: "PRONTO", resumo: "Está em a.mjs:3.", pendente: "", registro: "/t/registro.log", arquivos: "" };

test("traz a resposta e as quatro linhas, com nada onde está vazio", () => {
  assert.equal(textoDaResposta(base), [
    "Está em a.mjs:3.", "", "STATUS: PRONTO", "ARQUIVOS: nada", "VERIFICAÇÃO: gemini (leitura) | /t/registro.log", "PENDENTE: nada",
  ].join("\n"));
});

test("falha sem resposta começa pelo STATUS e diz o motivo", () => {
  const texto = textoDaResposta({ ...base, status: "BLOQUEADO", resumo: "", pendente: "passou do prazo", arquivos: "a.mjs" });
  assert.match(texto, /^STATUS: BLOQUEADO\nARQUIVOS: a\.mjs\n/);
  assert.match(texto, /PENDENTE: passou do prazo$/);
});
