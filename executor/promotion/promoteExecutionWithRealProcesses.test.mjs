// Deadline, interruption, unconfirmed death, a failing stash and an ignored file: with real git, hooks and child processes.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { after, test } from "node:test";
import { runGit } from "../worktrees/runGit.mjs";
import { PromotionFailure } from "./promotionFailure.mjs";
import { createPromotionScenario } from "./promotionForTest.mjs";
import { promoteExecution } from "./promoteExecution.mjs";
import { PromotionRejection } from "./promotionRejection.mjs";
import { runOwnerGit } from "./runOwnerGit.mjs";
import { killTree } from "../adapters/shared/killTree.mjs";

const scenarios = [];
async function scenario(options) {
  const s = await createPromotionScenario(options);
  scenarios.push(s);
  return s;
}
after(() => Promise.all(scenarios.map((s) => s.limpar())));

const head = (s) => s.git("rev-parse", "HEAD").then((out) => out.trim());
const status = (s) => s.git("status", "--porcelain", "--untracked-files=all");
const failure = (promise) => promise.then(() => null, (error) => error);
const HOOK_THAT_WARNS_AND_SLEEPS = ['echo vivo > ../hook-iniciou.txt', "sleep 60"];

async function waitForFile(file, ms = 15000) {
  for (let spent = 0; !existsSync(file); spent += 50) {
    if (spent > ms) throw new Error(`${file} did not appear`);
    await sleep(50);
  }
}

test("deadline exceeded with a hook whose child writes to the tree: kills everything, undoes, and nothing is written after the reset", async () => {
  const s = await scenario();
  await s.escreverHook("pre-commit", ["( while true; do echo x >> tocado.txt; sleep 0.05; done ) &", "sleep 60"]);
  const previous = await head(s);
  const error = await failure(promoteExecution(s.dados({ prazoDoCommitEmMs: 2000 })));
  assert.ok(error instanceof PromotionFailure, String(error));
  assert.match(error.message, /went past the deadline/);
  assert.equal(error.arvoreSuja, false, error.message);
  assert.equal(await head(s), previous);
  assert.equal(existsSync(path.join(s.raiz, "integracao.txt")), false, "the reset undid the read-tree");
  const size = (await stat(path.join(s.raiz, "tocado.txt"))).size;
  await sleep(1000);
  assert.equal((await stat(path.join(s.raiz, "tocado.txt"))).size, size, "the hook's child died: nothing writes after the reset");
  const record = await s.lerRegistroGravado();
  assert.equal(record.promocaoEmAndamento, null);
  assert.equal(record.promocao, undefined);
});

test("interruption during the hook: kills the tree, saves the state in the stash, undoes and records 'interrompida'", async () => {
  const s = await scenario();
  await s.escreverHook("pre-commit", HOOK_THAT_WARNS_AND_SLEEPS);
  const previous = await head(s);
  const control = new AbortController();
  const running = failure(promoteExecution(s.dados({ sinal: control.signal })));
  await waitForFile(path.join(path.dirname(s.raiz), "hook-iniciou.txt"));
  control.abort();
  const error = await running;
  assert.ok(error instanceof PromotionFailure, String(error));
  assert.equal(error.interrompida, true);
  assert.match(error.stash, /^[0-9a-f]{40}$/);
  assert.equal(await head(s), previous);
  assert.equal(existsSync(path.join(s.raiz, "integracao.txt")), false);
  const record = await s.lerRegistroGravado();
  assert.equal(record.ultimaFalhaDePromocao.motivo, "interrompida");
  assert.equal(record.ultimaFalhaDePromocao.stash, error.stash);
  assert.equal(record.promocaoEmAndamento, null);
});

test("interruption before the read-tree exits without touching the tree or leaving a mark", async () => {
  const s = await scenario();
  const control = new AbortController();
  control.abort();
  const previous = await head(s);
  const error = await failure(promoteExecution(s.dados({ sinal: control.signal })));
  assert.ok(error instanceof PromotionFailure);
  assert.equal(error.interrompida, true);
  assert.equal(error.arvoreSuja, false);
  assert.equal(await head(s), previous);
  assert.equal(await status(s), "");
  const record = await s.lerRegistroGravado();
  assert.equal(record.promocaoEmAndamento ?? null, null);
  assert.equal(record.ultimaFalhaDePromocao.motivo, "interrompida");
});

test("unconfirmed death: runs no stash or reset, warns about the live hook, and the next run refuses without undoing anything", async () => {
  const s = await scenario();
  const previous = await head(s);
  const runGitWithoutConfirmedDeath = async () => ({ codigo: null, prazoEsgotado: true, abortado: false, mortoConfirmado: false });
  const error = await failure(promoteExecution(s.dados({ runOwnerGit: runGitWithoutConfirmedDeath })));
  assert.ok(error instanceof PromotionFailure);
  assert.equal(error.arvoreSuja, true);
  assert.match(error.message, /a live hook may be/);
  assert.match(error.message, /index\.lock/);
  assert.equal(error.stash, null);
  assert.equal(await s.git("stash", "list"), "", "no stash was created");
  assert.equal(existsSync(path.join(s.raiz, "integracao.txt")), true, "the state stayed in the tree");
  assert.match(await status(s), /integracao\.txt/);
  assert.equal(await head(s), previous);
  const record = await s.lerRegistroGravado();
  assert.equal(record.promocaoEmAndamento.de, previous);
  assert.equal(record.promocaoEmAndamento.branch, "main");

  const statusBefore = await status(s);
  const next = await failure(promoteExecution(s.dados()));
  assert.ok(next instanceof PromotionRejection);
  assert.match(next.message, /may be from an interrupted promotion/);
  assert.match(next.message, new RegExp(previous));
  assert.equal(await status(s), statusBefore, "nothing was undone on its own");
  assert.equal(await s.git("stash", "list"), "");
});

test("the same refusal applies to a process killed without handling: a mark in the record and a dirty tree", async () => {
  const s = await scenario();
  const record = await s.lerRegistroGravado();
  await writeFile(path.join(s.pastaDaExecucao, "execucao.json"), JSON.stringify({ ...record, promocaoEmAndamento: { branch: "main", de: s.base, instante: "2026-01-01T00:00:00.000Z" } }));
  await writeFile(path.join(s.raiz, "a.txt"), "meio de uma promoção\n");
  const error = await failure(promoteExecution(s.dados()));
  assert.ok(error instanceof PromotionRejection);
  assert.match(error.message, /a\.txt/);
  assert.match(error.message, /interrupted promotion \(started at 2026-01-01/);
  assert.equal(await readFile(path.join(s.raiz, "a.txt"), "utf8"), "meio de uma promoção\n");
});

test("a stash that fails prevents the reset: the state stays in the tree and the message says undoing failed", async () => {
  const s = await scenario();
  await s.escreverHook("pre-commit", ["exit 1"]);
  const git = (args, options) => (args.includes("stash") && args.includes("create") ? Promise.reject(new Error("stash broke")) : runGit(args, options));
  const previous = await head(s);
  const error = await failure(promoteExecution(s.dados({ git })));
  assert.ok(error instanceof PromotionFailure);
  assert.equal(error.arvoreSuja, true);
  assert.match(error.message, /undoing failed \(stash broke\)/);
  assert.equal(existsSync(path.join(s.raiz, "integracao.txt")), true, "without a stash there was no reset");
  assert.equal(await head(s), previous);
  assert.ok((await s.lerRegistroGravado()).promocaoEmAndamento, "the mark stays, the tree is dirty");
});

test("the owner's edit to a tracked file during the hook goes to the stash", async () => {
  const s = await scenario();
  await s.escreverHook("pre-commit", ['echo "edição do dono" >> a.txt', "exit 1"]);
  const error = await failure(promoteExecution(s.dados()));
  assert.ok(error instanceof PromotionFailure);
  assert.match(await s.git("show", `${error.stash}:a.txt`), /edição do dono/);
  assert.equal(await status(s), "");
  assert.doesNotMatch(await readFile(path.join(s.raiz, "a.txt"), "utf8"), /edição do dono/);
});

test("refuses a file ignored by .gitignore that the integration brings, without overwriting it", async () => {
  const s = await scenario();
  await s.commitarNaMain({ ".gitignore": "integracao.txt\n" });
  await writeFile(path.join(s.raiz, "integracao.txt"), "segredo local ignorado\n");
  assert.equal(await status(s), "");
  const previous = await head(s);
  const error = await failure(promoteExecution(s.dados()));
  assert.ok(error instanceof PromotionRejection, String(error));
  assert.match(error.message, /would overwrite[\s\S]*integracao\.txt/);
  assert.equal(await readFile(path.join(s.raiz, "integracao.txt"), "utf8"), "segredo local ignorado\n");
  assert.equal(await head(s), previous);
  assert.equal((await s.lerRegistroGravado()).promocaoEmAndamento ?? null, null);
});

test("refuses an ignored file in place of a folder that the integration brings", async () => {
  const s = await scenario({ arquivosDaIntegracao: { "pasta/dentro.txt": "x\n" } });
  await s.commitarNaMain({ ".gitignore": "pasta\n" });
  await writeFile(path.join(s.raiz, "pasta"), "sou um arquivo\n");
  const error = await failure(promoteExecution(s.dados()));
  assert.ok(error instanceof PromotionRejection, String(error));
  assert.match(error.message, /\npasta$/);
  assert.equal(await readFile(path.join(s.raiz, "pasta"), "utf8"), "sou um arquivo\n");
});

test("refuses an ignored folder in place of a file that the integration brings", async () => {
  const s = await scenario({ arquivosDaIntegracao: { docs: "sou um arquivo\n" } });
  await s.commitarNaMain({ ".gitignore": "docs/\n" });
  await mkdir(path.join(s.raiz, "docs"));
  await writeFile(path.join(s.raiz, "docs", "meu.txt"), "meu\n");
  const error = await failure(promoteExecution(s.dados()));
  assert.ok(error instanceof PromotionRejection, String(error));
  assert.match(error.message, /\ndocs$/);
  assert.equal(await readFile(path.join(s.raiz, "docs", "meu.txt"), "utf8"), "meu\n");
});

test("runOwnerGit: with an unconfirmed death, returns right away without waiting for git to exit", async () => {
  const s = await scenario();
  let killedForReal;
  const kill = (child) => { killedForReal = killTree(child); return Promise.resolve(false); };
  const started = Date.now();
  const result = await runOwnerGit(["-c", "alias.dorme=!sleep 30", "dorme"], { cwd: s.raiz, log: path.join(s.pastaDaExecucao, "x.log"), prazoEmMs: 300, matar: kill });
  assert.equal(result.mortoConfirmado, false);
  assert.equal(result.prazoEsgotado, true);
  assert.ok(Date.now() - started < 5000);
  await killedForReal;
});

test("runOwnerGit: aborting the signal kills the tree and returns aborted with the death confirmed", async () => {
  const s = await scenario();
  const control = new AbortController();
  setTimeout(() => control.abort(), 400);
  const result = await runOwnerGit(["-c", "alias.dorme=!sleep 30", "dorme"], { cwd: s.raiz, log: path.join(s.pastaDaExecucao, "y.log"), sinal: control.signal });
  assert.equal(result.abortado, true);
  assert.equal(result.mortoConfirmado, true);
  assert.notEqual(result.codigo, 0);
});
