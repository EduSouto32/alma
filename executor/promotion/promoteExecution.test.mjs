import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { after, test } from "node:test";
import { ExecutionError } from "../execution/executionError.mjs";
import { LOCK_FILE } from "../execution/lockExecution.mjs";
import { PromotionFailure } from "./promotionFailure.mjs";
import { CHECK_BOTH_AGREE, CHECK_RED, createPromotionScenario, saveRecord } from "./promotionForTest.mjs";
import { promoteExecution } from "./promoteExecution.mjs";
import { PromotionRejection } from "./promotionRejection.mjs";

const scenarios = [];
async function scenario(options) {
  const s = await createPromotionScenario(options);
  scenarios.push(s);
  return s;
}
after(() => Promise.all(scenarios.map((s) => s.limpar())));

const head = (s) => s.git("rev-parse", "HEAD").then((out) => out.trim());
const status = (s) => s.git("status", "--porcelain", "--untracked-files=all");

/** Nothing was touched: HEAD equal, clean tree, no promocao in the record, no lock. */
async function assertUntouched(s, headBefore) {
  assert.equal(await head(s), headBefore);
  assert.equal(await status(s), "");
  assert.equal((await s.lerRegistroGravado()).promocao, undefined);
  assert.equal(existsSync(path.join(s.pastaDaExecucao, LOCK_FILE)), false);
}

async function refuse(s, pattern, extra = {}) {
  const previous = await head(s);
  await assert.rejects(promoteExecution(s.dados(extra)), (error) => {
    assert.ok(error instanceof PromotionRejection, `${error.name}: ${error.message}`);
    assert.match(error.message, pattern);
    return true;
  });
  assert.equal(await head(s), previous);
  assert.equal(existsSync(path.join(s.pastaDaExecucao, LOCK_FILE)), false);
}

test("promotes in a single commit, with the integration tree, the owner's identity, and without running the check the final already proved", async () => {
  const s = await scenario({ registro: { check: CHECK_RED } });
  const previous = await head(s);
  const warnings = [];
  const result = await promoteExecution(s.dados({ avisar: (line) => warnings.push(line), agora: () => new Date("2026-02-03T04:05:06.000Z") }));
  assert.equal(result.resultado, "promovida");
  assert.equal(result.de, previous);
  assert.equal(result.sha, await head(s));
  assert.equal((await s.git("rev-parse", "HEAD^")).trim(), previous);
  assert.equal((await s.git("rev-list", "--count", `${previous}..HEAD`)).trim(), "1");
  assert.equal((await s.git("rev-parse", "HEAD^{tree}")).trim(), (await s.git("rev-parse", `${s.shaDaIntegracao}^{tree}`)).trim());
  assert.equal((await s.git("log", "-1", "--format=%an")).trim(), "Teste");
  const message = await s.git("log", "-1", "--format=%B");
  assert.match(message, /^Deliver what the plan asks for\./);
  assert.match(message, /- uma \(mecanico\)\n- outra \(front\)/);
  assert.equal((await readFile(path.join(s.raiz, "integracao.txt"), "utf8")).replace(/\r\n/g, "\n"), "do plano\n");
  assert.equal(await status(s), "");
  assert.match(warnings.join("\n"), /already proved/);
  assert.equal(existsSync(path.join(s.pastaDaExecucao, "logs", "check-promocao.log")), false);

  const record = await s.lerRegistroGravado();
  assert.deepEqual(record.promocao, { branch: "main", de: previous, sha: result.sha, instante: "2026-02-03T04:05:06.000Z", nota: null });
  assert.equal(record.promocaoEmAndamento, null, "the promotion-in-progress mark is cleared at the end");
  assert.equal((await s.git("branch", "--list", s.branchDaIntegracao)).trim() !== "", true, "the integration is not deleted");
  assert.equal(existsSync(path.join(s.pastaDaExecucao, LOCK_FILE)), false);
});

test("uses the owner's environment-variable identity in the commit", async () => {
  const s = await scenario();
  const saved = { n: process.env.GIT_AUTHOR_NAME, e: process.env.GIT_AUTHOR_EMAIL };
  process.env.GIT_AUTHOR_NAME = "Dono do Ambiente";
  process.env.GIT_AUTHOR_EMAIL = "dono@ambiente.example";
  try {
    await promoteExecution(s.dados());
  } finally {
    for (const [name, value] of [["GIT_AUTHOR_NAME", saved.n], ["GIT_AUTHOR_EMAIL", saved.e]]) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
  assert.equal((await s.git("log", "-1", "--format=%an <%ae>")).trim(), "Dono do Ambiente <dono@ambiente.example>");
});

test("uses the owner's message when given, and refuses an empty message", async () => {
  const s = await scenario();
  const previous = await head(s);
  await refuse(s, /message is empty/, { mensagem: "  \n" });
  assert.equal(await status(s), "");
  await promoteExecution(s.dados({ mensagem: "Minha mensagem\n\ncorpo" }));
  assert.equal((await s.git("log", "-1", "--format=%B")).trim(), "Minha mensagem\n\ncorpo");
  assert.notEqual(await head(s), previous);
});

test("when the branch moved, runs the check on the candidate, promotes the merged tree and removes the check's worktree", async () => {
  const s = await scenario({ registro: { check: CHECK_BOTH_AGREE } });
  await s.commitarNaMain({ "depois.txt": "depois\n" });
  const previous = await head(s);
  const result = await promoteExecution(s.dados());
  assert.equal(result.resultado, "promovida");
  assert.equal((await s.git("rev-parse", "HEAD^")).trim(), previous);
  assert.equal(existsSync(path.join(s.raiz, "integracao.txt")) && existsSync(path.join(s.raiz, "depois.txt")), true);
  assert.equal(result.nota, null);
  assert.match(await readFile(path.join(s.pastaDaExecucao, "logs", "check-promocao.log"), "utf8"), /^\$ node/);
  assert.equal((await s.git("worktree", "list", "--porcelain")).split("worktree ").length - 1, 1, "only the owner's worktree remains");
  assert.equal((await s.git("branch", "--list", "soul-agents/exec-1/check-promocao*")).trim(), "");
  assert.equal(await status(s), "");
});

test("red check on the candidate does not promote, keeps the check's worktree and the owner's tree intact", async () => {
  const s = await scenario({ registro: { check: CHECK_RED } });
  await s.commitarNaMain({ "depois.txt": "depois\n" });
  const previous = await head(s);
  await assert.rejects(promoteExecution(s.dados()), (error) => {
    assert.ok(error instanceof PromotionFailure);
    assert.match(error.message, /code 1/);
    const folder = /check worktree kept in (.+)$/.exec(error.message)?.[1];
    assert.ok(folder && existsSync(folder), "the check's worktree stays");
    return true;
  });
  await assertUntouched(s, previous);
  assert.ok((await s.lerRegistroGravado()).ultimaFalhaDePromocao.motivo.includes("code 1"));
});

test("refuses an execution that is not finished", async () => {
  const s = await scenario({ registro: { situacao: "incompleta" } });
  await refuse(s, /is not finished \(status: incompleta\)/);
  assert.equal(await status(s), "");
});

test("refuses when the integration moved after the record", async () => {
  const s = await scenario();
  const record = await s.lerRegistroGravado();
  await saveRecord(s.pastaDaExecucao, { ...record, integracao: { ...record.integracao, sha: s.base } });
  await refuse(s, /moved after the execution/);
});

test("refuses an execution already promoted and does not make a second commit", async () => {
  const s = await scenario();
  await promoteExecution(s.dados());
  const later = await head(s);
  await refuse(s, /was already promoted to main/);
  assert.equal(await head(s), later);
});

test("refuses a detached HEAD", async () => {
  const s = await scenario();
  await s.git("checkout", "-q", "--detach");
  await refuse(s, /detached/);
});

test("refuses when HEAD is on another branch", async () => {
  const s = await scenario();
  await s.git("checkout", "-q", "-b", "outra");
  await refuse(s, /is on outra, not on main/);
});

test("refuses a change to a tracked file and an untracked file, without touching them", async () => {
  const s = await scenario();
  await writeFile(path.join(s.raiz, "a.txt"), "mexido\n");
  await refuse(s, /changes or untracked files[\s\S]*a\.txt/);
  assert.equal(await readFile(path.join(s.raiz, "a.txt"), "utf8"), "mexido\n");
  await s.git("checkout", "--", "a.txt");
  await writeFile(path.join(s.raiz, "novo.txt"), "novo\n");
  await refuse(s, /untracked files[\s\S]*novo\.txt/);
  assert.equal(await readFile(path.join(s.raiz, "novo.txt"), "utf8"), "novo\n");
});

test("refuses an untracked file that the integration would overwrite", async () => {
  const s = await scenario();
  await writeFile(path.join(s.raiz, "integracao.txt"), "meu\n");
  await refuse(s, /untracked files[\s\S]*integracao\.txt/);
  assert.equal(await readFile(path.join(s.raiz, "integracao.txt"), "utf8"), "meu\n");
});

for (const [name, prepare, pattern] of [
  ["merge", async (s) => writeFile(path.join(s.raiz, ".git", "MERGE_HEAD"), `${s.base}\n`), /a merge/],
  ["rebase", async (s) => mkdir(path.join(s.raiz, ".git", "rebase-merge")), /a rebase/],
  ["cherry-pick", async (s) => writeFile(path.join(s.raiz, ".git", "CHERRY_PICK_HEAD"), `${s.base}\n`), /a cherry-pick/],
]) {
  test(`refuses with ${name} in progress`, async () => {
    const s = await scenario();
    await prepare(s);
    await refuse(s, pattern);
  });
}

test("a conflict with the branch refuses listing the files and touches nothing", async () => {
  const s = await scenario();
  await s.git("checkout", "-q", s.branchDaIntegracao);
  await s.commitarNaMain({ "a.txt": "da integração\n" }, "integration changes a");
  await s.git("checkout", "-q", "main");
  const record = await s.lerRegistroGravado();
  await saveRecord(s.pastaDaExecucao, { ...record, integracao: { ...record.integracao, sha: (await s.git("rev-parse", s.branchDaIntegracao)).trim() } });
  await s.commitarNaMain({ "a.txt": "da main\n" }, "main changes a");
  await refuse(s, /conflicts with main in: a\.txt/);
  assert.equal(await readFile(path.join(s.raiz, "a.txt"), "utf8"), "da main\n");
  assert.equal(await status(s), "");
});

test("nothing to promote when the branch already has the integration: does not commit and records that the branch already had the content", async () => {
  const s = await scenario();
  await s.git("merge", "-q", "--ff-only", s.branchDaIntegracao);
  const previous = await head(s);
  assert.deepEqual(await promoteExecution(s.dados({ agora: () => new Date("2026-03-04T05:06:07.000Z") })), { resultado: "nada-a-promover" });
  assert.equal(await head(s), previous);
  assert.deepEqual((await s.lerRegistroGravado()).promocao, { branch: "main", de: previous, sha: previous, instante: "2026-03-04T05:06:07.000Z", nota: "the branch already had this content" });
});

test("commit made and record not written: running again records the promotion with the HEAD's sha", async () => {
  const s = await scenario();
  const { sha } = await promoteExecution(s.dados());
  const { promocao, promocaoEmAndamento, ...withoutPromotion } = await s.lerRegistroGravado();
  await saveRecord(s.pastaDaExecucao, withoutPromotion);
  assert.deepEqual(await promoteExecution(s.dados()), { resultado: "nada-a-promover" });
  const recorded = (await s.lerRegistroGravado()).promocao;
  assert.equal(recorded.sha, sha);
  assert.equal(recorded.nota, "the branch already had this content");
});

test("hook that refuses: saves the state in a stash, goes back to HEAD and notes the stash in the record", async () => {
  const s = await scenario();
  await s.escreverHook("pre-commit", ['echo "hook: not allowed" >&2', "exit 1"]);
  const previous = await head(s);
  const error = await promoteExecution(s.dados()).then(() => null, (e) => e);
  assert.ok(error instanceof PromotionFailure, String(error));
  assert.match(error.message, /finished with code 1/);
  assert.match(error.stash, /^[0-9a-f]{40}$/);
  await assertUntouched(s, previous);
  assert.equal((await s.git("cat-file", "-t", error.stash)).trim(), "commit");
  assert.equal((await s.git("show", `${error.stash}:integracao.txt`)), "do plano\n");
  assert.match(await s.git("stash", "list"), /soul-agents: state before undoing the promotion of exec-1/);
  assert.equal(existsSync(path.join(s.raiz, "integracao.txt")), false);
  assert.match(await readFile(path.join(s.pastaDaExecucao, "logs", "promocao-commit.log"), "utf8"), /hook: not allowed/);
  const record = await s.lerRegistroGravado();
  assert.equal(record.ultimaFalhaDePromocao.stash, error.stash);
  assert.equal(record.promocao, undefined);
  assert.equal((await s.git("branch", "--list", s.branchDaIntegracao)).trim() !== "", true);
});

test("hook that changes the tree: promotes and warns which files the check did not cover", async () => {
  const s = await scenario();
  await s.escreverHook("pre-commit", ['echo "formatado" >> a.txt', "git add a.txt"]);
  const result = await promoteExecution(s.dados());
  assert.equal(result.resultado, "promovida");
  assert.match(result.nota, /the check did not cover it: a\.txt/);
  assert.equal((await s.lerRegistroGravado()).promocao.nota, result.nota);
  assert.match(await readFile(path.join(s.raiz, "a.txt"), "utf8"), /formatado/);
});

test("hook that changes a file without adding it to the commit: warns about the loose change", async () => {
  const s = await scenario();
  await s.escreverHook("pre-commit", ['echo "solto" >> a.txt']);
  const result = await promoteExecution(s.dados());
  assert.match(result.nota, /outside the commit:\n M a\.txt/);
});

test("hook that creates a file and refuses: the reset takes what was tracked and the warning lists what was left over", async () => {
  const s = await scenario();
  await s.escreverHook("pre-commit", ['echo "x" > lixo-do-hook.txt', "exit 1"]);
  const error = await promoteExecution(s.dados()).then(() => null, (e) => e);
  assert.ok(error instanceof PromotionFailure);
  assert.match(error.message, /files the hook created were left over:\n\?\? lixo-do-hook\.txt/);
  assert.equal(existsSync(path.join(s.raiz, "integracao.txt")), false);
});

test("a nonexistent execution is refused without creating the folder", async () => {
  const s = await scenario();
  await assert.rejects(promoteExecution(s.dados({ execucao: "nao-existe" })), (error) => error instanceof ExecutionError && /does not exist/.test(error.message));
  assert.equal(existsSync(path.join(s.executionsFolder, "nao-existe")), false);
});

test("another live process's lock refuses before reading the record", async () => {
  const s = await scenario();
  await writeFile(path.join(s.pastaDaExecucao, "execucao.json"), "{ quebrado");
  await writeFile(path.join(s.pastaDaExecucao, LOCK_FILE), JSON.stringify({ pid: process.pid, instante: "2026-01-01T00:00:00.000Z", token: "de-outro" }));
  await assert.rejects(promoteExecution(s.dados()), (error) => error instanceof ExecutionError && /is already running/.test(error.message));
  assert.equal(JSON.parse(await readFile(path.join(s.pastaDaExecucao, LOCK_FILE), "utf8")).token, "de-outro", "the foreign lock stays");
});

test("the lock is released after a refusal and after a failure", async () => {
  const s = await scenario({ registro: { situacao: "incompleta" } });
  await refuse(s, /is not finished/);
  assert.deepEqual((await readdir(s.pastaDaExecucao)).filter((name) => name.startsWith("execucao.trava")), []);
});
