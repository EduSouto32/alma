import assert from "node:assert/strict";
import { test } from "node:test";
import { signatureOf, handEdited } from "./signature.mjs";

const gerado = (corpo) => `<!-- gerado ${signatureOf(corpo)} -->\n${corpo}`;

test("um arquivo gerado e intocado não está editado", () => {
  assert.equal(handEdited(gerado("# Padrão\n\nRegras.\n")), false);
});

test("uma linha acrescentada à mão é percebida", () => {
  assert.equal(handEdited(`${gerado("# Padrão\n\nRegras.\n")}\n## Só do Codex\n`), true);
});

test("uma letra trocada é percebida", () => {
  assert.equal(handEdited(gerado("# Padrão\n\nRegras.\n").replace("Regras", "Regros")), true);
});

test("trocar LF por CRLF não conta como edição", () => {
  assert.equal(handEdited(gerado("# Padrão\n\nRegras.\n").replace(/\n/g, "\r\n")), false);
});

test("sem assinatura (versão antiga da soulAgents), conta como não editado", () => {
  assert.equal(handEdited("<!-- padroes:gerado -->\nqualquer coisa\n"), false);
});

test("a assinatura tem formato fixo e muda com o conteúdo", () => {
  assert.match(signatureOf("a"), /^sha256:[0-9a-f]{16}$/);
  assert.notEqual(signatureOf("a"), signatureOf("b"));
});
