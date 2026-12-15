import assert from "node:assert/strict";
import { test } from "node:test";
import { responseText } from "./responseText.mjs";

const base = { ia: "gemini", modo: "leitura", status: "PRONTO", resumo: "It is in a.mjs:3.", pendente: "", registro: "/t/registro.log", arquivos: "" };

test("carries the response and the four lines, with nothing where it is empty", () => {
  assert.equal(responseText(base), [
    "It is in a.mjs:3.", "", "STATUS: PRONTO", "ARQUIVOS: nada", "VERIFICAÇÃO: gemini (leitura) | /t/registro.log", "PENDENTE: nada",
  ].join("\n"));
});

test("a failure without a response starts with STATUS and states the reason", () => {
  const text = responseText({ ...base, status: "BLOQUEADO", resumo: "", pendente: "passou do prazo", arquivos: "a.mjs" });
  assert.match(text, /^STATUS: BLOQUEADO\nARQUIVOS: a\.mjs\n/);
  assert.match(text, /PENDENTE: passou do prazo$/);
});
