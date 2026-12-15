import assert from "node:assert/strict";
import { test } from "node:test";
import { sessionHeader } from "./sessionHeader.mjs";

const linhas = (...eventos) => eventos.map((e) => (typeof e === "string" ? e : JSON.stringify(e))).join("\n");

test("usa o último título do fim do arquivo", () => {
  const fim = linhas({ type: "ai-title", aiTitle: "Antigo" }, { type: "ai-title", aiTitle: "Migração do produtor" });
  assert.equal(sessionHeader({ inicio: "", fim }).titulo, "Migração do produtor");
});

test("o título renomeado pela pessoa vale mais que o automático", () => {
  const fim = linhas({ type: "custom-title", customTitle: "Meu nome" }, { type: "ai-title", aiTitle: "Automático" });
  assert.equal(sessionHeader({ inicio: "", fim }).titulo, "Meu nome");
});

test("sem título no fim, procura no começo", () => {
  const inicio = linhas({ type: "ai-title", aiTitle: "Do começo" });
  assert.equal(sessionHeader({ inicio, fim: "" }).titulo, "Do começo");
});

test("sem título gravado, usa a primeira mensagem da pessoa, pulando as injetadas", () => {
  const inicio = linhas(
    { type: "user", isMeta: true, message: { content: "meta" } },
    { type: "user", message: { content: "<command-name>/clear</command-name>" } },
    { type: "user", cwd: "/p/x", message: { content: [{ type: "text", text: "  vamos   iniciar\na migração " }] } },
  );
  assert.deepEqual(sessionHeader({ inicio, fim: "" }), { cwd: "/p/x", titulo: "vamos iniciar a migração" });
});

test("linhas cortadas nas pontas são ignoradas e nada lido dá título vazio", () => {
  assert.deepEqual(sessionHeader({ inicio: '{"type":"us', fim: 'tle":"x"}' }), { cwd: null, titulo: "" });
  assert.deepEqual(sessionHeader({}), { cwd: null, titulo: "" });
});

test("título longo é cortado em 120 caracteres", () => {
  const fim = linhas({ type: "ai-title", aiTitle: "a".repeat(300) });
  assert.equal(sessionHeader({ inicio: "", fim }).titulo.length, 120);
});
