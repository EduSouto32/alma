import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { after, test } from "node:test";
import { criarWorktree } from "../worktrees/criarWorktree.mjs";
import { executarGit } from "../worktrees/executarGit.mjs";
import { criarCenarioDePromocao } from "./promocaoParaTeste.mjs";
import { promoverExecucao } from "./promoverExecucao.mjs";

const cenarios = [];
async function cenario() {
  const c = await criarCenarioDePromocao();
  cenarios.push(c);
  return c;
}
after(() => Promise.all(cenarios.map((c) => c.limpar())));

const worktree = (c, parte, extra = {}) =>
  criarWorktree({ raizDoRepo: c.raiz, execucao: c.id, parte, pastaTemporaria: c.pastaTemporaria, base: c.branchDaIntegracao, ...extra });
const branches = async (c) => (await c.git("for-each-ref", "--format=%(refname:lstrip=2)", "refs/heads")).split(/\r?\n/).filter(Boolean);

test("promovida: saem os worktrees, as branches das partes e a integração", async () => {
  const c = await cenario();
  const primeira = await worktree(c, "uma");
  const segunda = await worktree(c, "uma", { tentativa: 2 });
  await c.git("branch", "alma/exec-1/solta", c.shaDaIntegracao);
  const { resultado, sobras } = await promoverExecucao(c.dados());
  assert.deepEqual([resultado, sobras], ["promovida", []]);
  assert.deepEqual(await branches(c), ["main"]);
  for (const { pasta } of [primeira, segunda]) assert.equal(existsSync(pasta), false);
});

test("worktree com mudança sem commit fica, com a branch, e é avisado", async () => {
  const c = await cenario();
  const { pasta, branch } = await worktree(c, "uma");
  await writeFile(path.join(pasta, "solto.txt"), "trabalho\n");
  const { sobras } = await promoverExecucao(c.dados());
  assert.equal(sobras.length, 1);
  assert.match(sobras[0], /mudança não commitada/);
  assert.equal(existsSync(path.join(pasta, "solto.txt")), true);
  assert.deepEqual(await branches(c), [branch, "main"]);
});

test("worktree com commit que não está na integração fica e é avisado", async () => {
  const c = await cenario();
  const { pasta, branch } = await worktree(c, "uma");
  await executarGit(["commit", "-q", "--allow-empty", "-m", "tentativa"], { cwd: pasta });
  const { sobras } = await promoverExecucao(c.dados());
  assert.match(sobras.join(), /commit\(s\) que não estão/);
  assert.ok((await branches(c)).includes(branch));
});

test("não toca em worktree nem branch de outra execução, mesmo com o nome parecido", async () => {
  const c = await cenario();
  const outra = await worktree(c, "uma", { execucao: "exec-10" });
  await promoverExecucao(c.dados());
  assert.equal(existsSync(outra.pasta), true);
  assert.deepEqual(await branches(c), [outra.branch, "main"]);
});

test("integração aberta num worktree do dono fica, com a branch, e é avisada", async () => {
  const c = await cenario();
  const pasta = path.join(path.dirname(c.raiz), "inspecao");
  await c.git("worktree", "add", "-q", pasta, c.branchDaIntegracao);
  const { sobras } = await promoverExecucao(c.dados());
  assert.equal(sobras.length, 1);
  assert.match(sobras[0], /está aberta no worktree/);
  assert.equal((await executarGit(["rev-parse", "HEAD"], { cwd: pasta })).trim(), c.shaDaIntegracao);
});
