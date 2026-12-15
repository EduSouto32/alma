import assert from "node:assert/strict";
import { test } from "node:test";
import { signatureOf, handEdited } from "./signature.mjs";

const generated = (body) => `<!-- gerado ${signatureOf(body)} -->\n${body}`;

test("a generated and untouched file is not edited", () => {
  assert.equal(handEdited(generated("# Padrão\n\nRegras.\n")), false);
});

test("a line added by hand is noticed", () => {
  assert.equal(handEdited(`${generated("# Padrão\n\nRegras.\n")}\n## Só do Codex\n`), true);
});

test("a changed letter is noticed", () => {
  assert.equal(handEdited(generated("# Padrão\n\nRegras.\n").replace("Regras", "Regros")), true);
});

test("switching LF to CRLF does not count as an edit", () => {
  assert.equal(handEdited(generated("# Padrão\n\nRegras.\n").replace(/\n/g, "\r\n")), false);
});

test("without a signature (old version of soul-agents), it counts as not edited", () => {
  assert.equal(handEdited("<!-- soul-agents:gerado -->\nqualquer coisa\n"), false);
});

test("the signature has a fixed format and changes with the content", () => {
  assert.match(signatureOf("a"), /^sha256:[0-9a-f]{16}$/);
  assert.notEqual(signatureOf("a"), signatureOf("b"));
});
