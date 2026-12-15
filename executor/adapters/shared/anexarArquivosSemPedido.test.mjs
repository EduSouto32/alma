import assert from "node:assert/strict";
import { test } from "node:test";
import { anexarArquivosSemPedido } from "./anexarArquivosSemPedido.mjs";
import { ErroDeSaidaDoAdaptador } from "./errosDoAdaptador.mjs";

test("põe no erro do adaptador o que mudou sem pedido", async () => {
  const erro = new ErroDeSaidaDoAdaptador("claude", 1, "r.log");
  await anexarArquivosSemPedido(erro, async () => ["a.js"]);
  assert.deepEqual(erro.arquivosSemPedido, ["a.js"]);
});

test("se ler o status falha, a causa vai na mensagem e o erro original continua o mesmo", async () => {
  const erro = new ErroDeSaidaDoAdaptador("agy", 7, "r.log");
  await anexarArquivosSemPedido(erro, async () => { throw new Error("git quebrou"); });
  assert.match(erro.message, /código 7/);
  assert.match(erro.message, /git quebrou/);
  assert.deepEqual(erro.arquivosSemPedido, []);
});

test("erro que não é do adaptador fica intacto e nem consulta o status", async () => {
  const erro = new Error("outro");
  await anexarArquivosSemPedido(erro, async () => assert.fail("não deveria consultar"));
  assert.equal(erro.message, "outro");
});
