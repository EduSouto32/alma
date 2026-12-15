import assert from "node:assert/strict";
import { test } from "node:test";
import { situacaoDaExecucao } from "./situacaoDaExecucao.mjs";

const base = { paradaPelaCota: false, estados: ["pronta"], checkFinal: { verde: true } };

test("tudo pronto e check final verde: concluída, código 0", () => {
  assert.deepEqual(situacaoDaExecucao(base), { situacao: "concluida", codigo: 0 });
});

test("parou pela cota: código 3, mesmo com partes prontas", () => {
  assert.deepEqual(situacaoDaExecucao({ ...base, paradaPelaCota: true }), { situacao: "parou-pela-cota", codigo: 3 });
});

test("parte não pronta, check final vermelho ou ausente: incompleta, código 1", () => {
  assert.equal(situacaoDaExecucao({ ...base, estados: ["pronta", "falhou"] }).codigo, 1);
  assert.equal(situacaoDaExecucao({ ...base, checkFinal: { verde: false } }).codigo, 1);
  assert.equal(situacaoDaExecucao({ ...base, checkFinal: null }).codigo, 1);
});

test("interrompida vale mais que a cota e que tudo pronto: código 1", () => {
  assert.deepEqual(situacaoDaExecucao({ ...base, interrompida: true, paradaPelaCota: true }), { situacao: "interrompida", codigo: 1 });
});

test("erro de infraestrutura é incompleta com código 1, mesmo com tudo pronto ou parada pela cota", () => {
  assert.deepEqual(situacaoDaExecucao({ ...base, erroDeInfra: true }), { situacao: "incompleta", codigo: 1 });
  assert.deepEqual(situacaoDaExecucao({ ...base, erroDeInfra: true, paradaPelaCota: true }), { situacao: "incompleta", codigo: 1 });
});

test("parte falhou e outra parou pela cota: incompleta, código 1", () => {
  const dados = { ...base, paradaPelaCota: true, checkFinal: null };
  assert.deepEqual(situacaoDaExecucao({ ...dados, estados: ["falhou", "pendente"] }), { situacao: "incompleta", codigo: 1 });
  assert.deepEqual(situacaoDaExecucao({ ...dados, estados: ["pronta", "bloqueada", "pendente"] }), { situacao: "incompleta", codigo: 1 });
  assert.deepEqual(situacaoDaExecucao({ ...dados, estados: ["aguardando-revisao", "pendente"] }), { situacao: "incompleta", codigo: 1 });
});

test("parou pela cota com partes só prontas e pendentes: código 3", () => {
  assert.deepEqual(situacaoDaExecucao({ ...base, paradaPelaCota: true, checkFinal: null, estados: ["pronta", "pendente"] }), { situacao: "parou-pela-cota", codigo: 3 });
});
