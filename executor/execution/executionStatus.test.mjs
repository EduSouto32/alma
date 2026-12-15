import assert from "node:assert/strict";
import { test } from "node:test";
import { executionStatus } from "./executionStatus.mjs";

const base = { paradaPelaCota: false, estados: ["pronta"], checkFinal: { verde: true } };

test("everything ready and final check green: concluded, code 0", () => {
  assert.deepEqual(executionStatus(base), { situacao: "concluida", codigo: 0 });
});

test("stopped by quota: code 3, even with ready parts", () => {
  assert.deepEqual(executionStatus({ ...base, paradaPelaCota: true }), { situacao: "parou-pela-cota", codigo: 3 });
});

test("a part not ready, final check red or missing: incomplete, code 1", () => {
  assert.equal(executionStatus({ ...base, estados: ["pronta", "falhou"] }).codigo, 1);
  assert.equal(executionStatus({ ...base, checkFinal: { verde: false } }).codigo, 1);
  assert.equal(executionStatus({ ...base, checkFinal: null }).codigo, 1);
});

test("interrupted outweighs the quota and everything ready: code 1", () => {
  assert.deepEqual(executionStatus({ ...base, interrompida: true, paradaPelaCota: true }), { situacao: "interrompida", codigo: 1 });
});

test("infrastructure error is incomplete with code 1, even with everything ready or stopped by quota", () => {
  assert.deepEqual(executionStatus({ ...base, erroDeInfra: true }), { situacao: "incompleta", codigo: 1 });
  assert.deepEqual(executionStatus({ ...base, erroDeInfra: true, paradaPelaCota: true }), { situacao: "incompleta", codigo: 1 });
});

test("a part failed and another stopped by quota: incomplete, code 1", () => {
  const data = { ...base, paradaPelaCota: true, checkFinal: null };
  assert.deepEqual(executionStatus({ ...data, estados: ["falhou", "pendente"] }), { situacao: "incompleta", codigo: 1 });
  assert.deepEqual(executionStatus({ ...data, estados: ["pronta", "bloqueada", "pendente"] }), { situacao: "incompleta", codigo: 1 });
  assert.deepEqual(executionStatus({ ...data, estados: ["aguardando-revisao", "pendente"] }), { situacao: "incompleta", codigo: 1 });
});

test("stopped by quota with parts only ready and pending: code 3", () => {
  assert.deepEqual(executionStatus({ ...base, paradaPelaCota: true, checkFinal: null, estados: ["pronta", "pendente"] }), { situacao: "parou-pela-cota", codigo: 3 });
});
