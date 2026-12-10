import assert from "node:assert/strict";
import { test } from "node:test";
import { resumoDaSaida } from "./resumoDaSaida.mjs";

const linhas = (n, prefixo = "ok") => Array.from({ length: n }, (_, i) => `${prefixo} ${i}`);

test("saída curta volta inteira", () => {
  assert.equal(resumoDaSaida("a\nb\n"), "a\nb");
});

test("saída vazia volta vazia", () => {
  assert.equal(resumoDaSaida(""), "");
});

test("no limite exato, nada é cortado", () => {
  const saida = linhas(6).join("\n");
  assert.equal(resumoDaSaida(saida, { inicio: 2, falhas: 2, fim: 2 }), saida);
});

test("saída longa: começo, as falhas do meio e o fim, com o aviso do corte", () => {
  const saida = [...linhas(5, "inicio"), ...linhas(100), "not ok 7 - soma", "Erro: esperado 2", ...linhas(5, "fim")].join("\n");
  const resumo = resumoDaSaida(saida, { inicio: 5, falhas: 10, fim: 5 }).split("\n");
  assert.deepEqual(resumo.slice(0, 5), linhas(5, "inicio"));
  assert.match(resumo[5], /100 linhas cortadas/);
  assert.deepEqual(resumo.slice(6, 8), ["not ok 7 - soma", "Erro: esperado 2"]);
  assert.deepEqual(resumo.slice(-5), linhas(5, "fim"));
});

test("falhas demais: fica o limite e o aviso do resto", () => {
  const saida = [...linhas(2), ...linhas(30, "FAIL"), ...linhas(2)].join("\n");
  const resumo = resumoDaSaida(saida, { inicio: 2, falhas: 3, fim: 2 });
  assert.match(resumo, /mais 27 linhas de falha/);
  assert.equal(resumo.split("\n").filter((l) => l.startsWith("FAIL")).length, 3);
});

test("CRLF do Windows vira uma linha só", () => {
  assert.equal(resumoDaSaida("a\r\nb"), "a\nb");
});
