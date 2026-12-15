import assert from "node:assert/strict";
import { test } from "node:test";
import { acaoDaFerramenta } from "./acaoDaFerramenta.mjs";

test("arquivo vira só o nome, em barra normal ou invertida", () => {
  assert.deepEqual(acaoDaFerramenta({ name: "Read", input: { file_path: "C:\\p\\src\\worker.mjs" } }), { ferramenta: "Read", alvo: "worker.mjs" });
  assert.deepEqual(acaoDaFerramenta({ name: "Edit", input: { file_path: "/p/src/panel.js" } }), { ferramenta: "Edit", alvo: "panel.js" });
});

test("comando mostra só as duas primeiras palavras", () => {
  assert.deepEqual(acaoDaFerramenta({ name: "Bash", input: { command: "curl -H 'Authorization: x' https://a" } }), { ferramenta: "Bash", alvo: "curl -H" });
});

test("busca mostra o padrão, cortado no limite", () => {
  const acao = acaoDaFerramenta({ name: "Grep", input: { pattern: "x".repeat(60) } });
  assert.equal(acao.alvo.length, 48);
});

test("endereço mostra só o domínio", () => {
  assert.equal(acaoDaFerramenta({ name: "WebFetch", input: { url: "https://code.claude.com/docs/x?y=1" } }).alvo, "code.claude.com");
});

test("bloco sem nome é ignorado e entrada desconhecida fica sem alvo", () => {
  assert.equal(acaoDaFerramenta({ input: {} }), null);
  assert.equal(acaoDaFerramenta(null), null);
  assert.deepEqual(acaoDaFerramenta({ name: "Outra", input: { x: 1 } }), { ferramenta: "Outra", alvo: "" });
});
