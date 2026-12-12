import assert from "node:assert/strict";
import { test } from "node:test";
import { montarAvisoDoClaude } from "./avisoDoClaude.mjs";

test("com check: só o check exato, sem redirecionar, sem commit, sem sair da pasta, sem segredo", () => {
  const aviso = montarAvisoDoClaude({ temTerminal: true, check: "npm test" });
  assert.match(aviso, /check exatamente como está, `npm test`, sem argumento a mais e sem redirecionar/);
  assert.match(aviso, /Não faça commit/);
  assert.match(aviso, /Não saia desta pasta/);
  assert.match(aviso, /Não leia \.env, chaves nem certificados/);
});

test("não repete o aviso do agy: nada de 'não rode testes' nem 'git não funciona'", () => {
  const aviso = montarAvisoDoClaude({ temTerminal: true, check: "npm test" });
  assert.doesNotMatch(aviso, /git não funciona|Não rode build/);
});

test("terminal sem check: só git status e git diff", () => {
  assert.match(montarAvisoDoClaude({ temTerminal: true }), /só git status, git status --short, git diff e git diff HEAD/);
});

test("sem terminal, não fala de comando nem de commit", () => {
  const aviso = montarAvisoDoClaude({ temTerminal: false, check: "npm test" });
  assert.doesNotMatch(aviso, /check|commit/);
  assert.match(aviso, /Não saia desta pasta/);
});

test("com check, lista só as formas exatas de git", () => {
  assert.match(montarAvisoDoClaude({ temTerminal: true, check: "npm test" }), /só git status, git status --short, git diff e git diff HEAD/);
});
