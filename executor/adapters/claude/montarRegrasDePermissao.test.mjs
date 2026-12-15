import assert from "node:assert/strict";
import { test } from "node:test";
import { ErroDeCheckInvalidoDoClaude } from "./errosDoClaude.mjs";
import { montarRegrasDePermissao } from "./montarRegrasDePermissao.mjs";

const COMPLETO = ["Read", "Grep", "Glob", "Edit", "Write", "Bash"];

test("com terminal, tira o Bash puro e põe só o check exato e a leitura do git, cada regra no seu item", () => {
  assert.deepEqual(montarRegrasDePermissao({ ferramentas: COMPLETO, check: "npm test" }), [
    "Read", "Grep", "Glob", "Edit", "Write", "Bash(npm test)", "Bash(git status)", "Bash(git status --short)", "Bash(git diff)", "Bash(git diff HEAD)",
  ]);
});

test("com terminal e sem check, só a leitura do git", () => {
  assert.deepEqual(montarRegrasDePermissao({ ferramentas: ["Bash"] }), ["Bash(git status)", "Bash(git status --short)", "Bash(git diff)", "Bash(git diff HEAD)"]);
});

test("sem terminal, nada de Bash, e o check dado é ignorado até quando inválido", () => {
  assert.deepEqual(montarRegrasDePermissao({ ferramentas: ["Read", "Grep"], check: "a (b)" }), ["Read", "Grep"]);
});

test("nunca devolve o Bash puro", () => {
  assert.ok(!montarRegrasDePermissao({ ferramentas: COMPLETO, check: "npm test" }).includes("Bash"));
});

test("check com parênteses, quebra de linha ou vazio é erro explícito", () => {
  for (const check of ["npm test (x)", "a\nb", "a\rb", "npm run (x", "npm *", "", "   ", 5]) {
    assert.throws(() => montarRegrasDePermissao({ ferramentas: ["Bash"], check }), ErroDeCheckInvalidoDoClaude, JSON.stringify(check));
  }
});

test("espaços nas pontas do check saem da regra", () => {
  assert.ok(montarRegrasDePermissao({ ferramentas: ["Bash"], check: "  npm test  " }).includes("Bash(npm test)"));
});

test("nenhuma regra do terminal é de prefixo: sem :* nem curinga", () => {
  const regras = montarRegrasDePermissao({ ferramentas: COMPLETO, check: "npm test" });
  assert.ok(regras.filter((r) => r.startsWith("Bash(")).every((r) => !r.includes("*")));
});

test("check composto vai inteiro na regra exata", () => {
  assert.ok(montarRegrasDePermissao({ ferramentas: ["Bash"], check: "npm run a && npm run b; npm run c" }).includes("Bash(npm run a && npm run b; npm run c)"));
});
