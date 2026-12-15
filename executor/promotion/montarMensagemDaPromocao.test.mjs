import assert from "node:assert/strict";
import { test } from "node:test";
import { montarMensagemDaPromocao } from "./montarMensagemDaPromocao.mjs";

test("a mensagem tem o objetivo na primeira linha e uma linha por parte", () => {
  const mensagem = montarMensagemDaPromocao({ id: "e1", objetivo: "  Fazer X.  ", partes: [{ id: "a", papel: "front" }, { id: "b", papel: "mecanico" }] });
  assert.equal(mensagem, "Fazer X.\n\nPartes da execução e1:\n- a (front)\n- b (mecanico)\n");
});
