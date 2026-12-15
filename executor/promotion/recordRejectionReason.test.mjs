import assert from "node:assert/strict";
import { test } from "node:test";
import { recordRejectionReason } from "./recordRejectionReason.mjs";

const registro = (mudancas = {}) => ({ id: "e1", situacao: "concluida", integracao: { branch: "soul-agents/e1/_integracao", sha: "abc" }, ...mudancas });

test("aceita execução concluída com a integração onde o registro disse", () => {
  assert.equal(recordRejectionReason(registro(), "abc"), null);
});

test("recusa quando a situação não é concluída, inclusive sem situação", () => {
  assert.match(recordRejectionReason(registro({ situacao: "parou-pela-cota" }), "abc"), /parou-pela-cota/);
  assert.match(recordRejectionReason(registro({ situacao: undefined }), "abc"), /sem situação/);
});

test("recusa quando a ponta da integração não é a do registro", () => {
  assert.match(recordRejectionReason(registro(), "def"), /registro diz abc, a branch está em def/);
});

test("recusa execução já promovida, mesmo concluída", () => {
  assert.match(recordRejectionReason(registro({ promocao: { branch: "main", sha: "123" } }), "abc"), /já foi promovida para main \(commit 123\)/);
});

test("recusa registro sem integração ou sem sha", () => {
  assert.match(recordRejectionReason(registro({ integracao: undefined }), "abc"), /não tem a integração/);
  assert.match(recordRejectionReason(registro({ integracao: { branch: "x", sha: null } }), "abc"), /não tem a integração/);
});
