import assert from "node:assert/strict";
import { test } from "node:test";
import { attachUnrequestedFiles } from "./attachUnrequestedFiles.mjs";
import { AdapterOutputError } from "./adapterErrors.mjs";

test("põe no erro do adaptador o que mudou sem pedido", async () => {
  const erro = new AdapterOutputError("claude", 1, "r.log");
  await attachUnrequestedFiles(erro, async () => ["a.js"]);
  assert.deepEqual(erro.unrequestedFiles, ["a.js"]);
});

test("se ler o status falha, a causa vai na mensagem e o erro original continua o mesmo", async () => {
  const erro = new AdapterOutputError("agy", 7, "r.log");
  await attachUnrequestedFiles(erro, async () => { throw new Error("git quebrou"); });
  assert.match(erro.message, /código 7/);
  assert.match(erro.message, /git quebrou/);
  assert.deepEqual(erro.unrequestedFiles, []);
});

test("erro que não é do adaptador fica intacto e nem consulta o status", async () => {
  const erro = new Error("outro");
  await attachUnrequestedFiles(erro, async () => assert.fail("não deveria consultar"));
  assert.equal(erro.message, "outro");
});
