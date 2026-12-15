import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { WorktreeError } from "./worktreeError.mjs";
import { worktreeLocation } from "./worktreeLocation.mjs";

const base = path.resolve("/projetos/meu-repo");
const entrada = { raizDoRepo: base, execucao: "exec-1", parte: "parte-a", pastaTemporaria: path.resolve("/tmp-falso") };

test("a pasta fica ao lado do repo, em <repo>.worktrees/<execucao>/<parte>, e a branch é soul-agents/<execucao>/<parte>", () => {
  const { pasta, branch } = worktreeLocation(entrada);
  assert.equal(pasta, path.join(path.dirname(base), "meu-repo.worktrees", "exec-1", "parte-a"));
  assert.equal(branch, "soul-agents/exec-1/parte-a");
});

test("recusa ids fora de ^[a-z0-9][a-z0-9-]*$ dizendo qual é o campo", () => {
  const invalidos = ["", "-a", "A", "a_b", "a/b", "a b", "..", "a.b", 3, null, undefined];
  for (const valor of invalidos) {
    assert.throws(() => worktreeLocation({ ...entrada, execucao: valor }), (e) => e instanceof WorktreeError && /execucao inválido/.test(e.message));
    assert.throws(() => worktreeLocation({ ...entrada, parte: valor }), (e) => e instanceof WorktreeError && /parte inválido/.test(e.message));
  }
});

test("aceita ids com dígitos e hífen no meio e no fim", () => {
  assert.equal(worktreeLocation({ ...entrada, parte: "0a-b-" }).branch, "soul-agents/exec-1/0a-b-");
});

test("recusa pastaTemporaria que não é texto ou está vazia", () => {
  for (const pastaTemporaria of ["", "   ", null, undefined, 3]) {
    assert.throws(() => worktreeLocation({ ...entrada, pastaTemporaria }), (e) => e instanceof WorktreeError && /pastaTemporaria inválida/.test(e.message));
  }
});

test("recusa pasta dentro da pasta temporária", () => {
  const pastaTemporaria = path.dirname(base);
  assert.throws(() => worktreeLocation({ ...entrada, pastaTemporaria }), /pasta temporária/);
  assert.throws(() => worktreeLocation({ ...entrada, pastaTemporaria: path.resolve("/") }), /pasta temporária/);
});

test("aceita pasta temporária vizinha de nome parecido", () => {
  const pastaTemporaria = path.join(path.dirname(base), "meu-repo.worktrees-x");
  assert.doesNotThrow(() => worktreeLocation({ ...entrada, pastaTemporaria }));
});

test("no Windows compara sem caixa", { skip: process.platform !== "win32" }, () => {
  const pastaTemporaria = path.dirname(base).toUpperCase();
  assert.throws(() => worktreeLocation({ ...entrada, pastaTemporaria }), /pasta temporária/);
});

test("tentativa 1 (padrão ou explícita) mantém os nomes; da 2 em diante pasta e branch ganham .<n>", () => {
  const primeira = worktreeLocation(entrada);
  assert.deepEqual(worktreeLocation({ ...entrada, tentativa: 1 }), primeira);
  const segunda = worktreeLocation({ ...entrada, tentativa: 2 });
  assert.equal(segunda.pasta, `${primeira.pasta}.2`);
  assert.equal(segunda.branch, "soul-agents/exec-1/parte-a.2");
  assert.equal(worktreeLocation({ ...entrada, tentativa: 12 }).branch, "soul-agents/exec-1/parte-a.12");
});

test("recusa tentativa que não é inteiro a partir de 1", () => {
  for (const tentativa of [0, -1, 1.5, "2", null, NaN]) {
    assert.throws(() => worktreeLocation({ ...entrada, tentativa }), (e) => e instanceof WorktreeError && /tentativa inválida/.test(e.message));
  }
});

test("a tentativa de uma parte nunca colide com outra parte (o '.' não existe nos ids)", () => {
  assert.notEqual(worktreeLocation({ ...entrada, parte: "parte-a", tentativa: 2 }).branch, worktreeLocation({ ...entrada, parte: "parte-a-2" }).branch);
});
