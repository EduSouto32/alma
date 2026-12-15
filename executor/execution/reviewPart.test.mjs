import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { after, test } from "node:test";
import { runGit } from "../worktrees/runGit.mjs";
import { recordPartWork } from "../worktrees/recordPartWork.mjs";
import { ExecutionError } from "./executionError.mjs";
import { runPlan } from "./runPlan.mjs";
import { createFakeAdapter, createRepositoryWithCheck, createFakeReviewer, writerPart, testPlan, veredito } from "./executionForTest.mjs";
import { readRecord } from "./readRecord.mjs";
import { runCheck as realCheck } from "./runCheck.mjs";

const repos = [];
after(() => Promise.all(repos.map((repo) => repo.limpar())));

const finding = { arquivo: "a/x.txt", linha: 3, defeito: "não valida a entrada", correcao: "validar", bloqueia: true };
const observation = { arquivo: "a/x.txt", linha: null, defeito: "nome pouco claro", correcao: "renomear", bloqueia: false };
const SHA = /^[0-9a-f]{40}$/;
const branchCommit = async ({ repo, result }) => (await runGit(["rev-parse", `refs/heads/soul-agents/${result.id}/a`], { cwd: repo.raiz })).trim();
const partA = (changes = {}) => writerPart("a", { revisar: true, ...changes });
const scriptOfA = (fix) => ({ a: { arquivos: { "a/x.txt": "1" }, ...(fix && { correcao: fix }) } });

async function run(parts, { roteiro, respostas, fakeReviewer = createFakeReviewer(respostas), ...options }) {
  const repo = await createRepositoryWithCheck();
  repos.push(repo);
  const fake = createFakeAdapter(roteiro);
  const result = await runPlan({
    plano: testPlan(parts),
    raizDoRepo: repo.raiz,
    pastaTemporaria: repo.pastaTemporaria,
    executionsFolder: repo.executionsFolder,
    adaptadores: { gemini: fake.adaptador, implementer: fake.adaptador },
    base: "main",
    lerCota: async () => "normal",
    reviewer: fakeReviewer.reviewer,
    ...options,
  });
  const record = await readRecord(result.pastaDaExecucao);
  const part = record.partes.find((item) => item.id === "a");
  const filesInIntegration = (await runGit(["ls-tree", "-r", "--name-only", result.branchDaIntegracao], { cwd: repo.raiz })).split("\n");
  const worktree = path.join(path.dirname(repo.raiz), "repo.worktrees", result.id, "a");
  return { repo, fake, fakeReviewer, result, record, part, filesInIntegration, worktree };
}

test("green check: writes the part's diff to logs/ and calls the reviewer in normal mode; PASSOU merges as a common part", async () => {
  const { part, fakeReviewer, filesInIntegration, worktree, result } = await run([partA()], {
    roteiro: scriptOfA(), respostas: [veredito("PASSOU", [], "carga real")],
  });
  assert.equal(part.estado, "pronta");
  assert.equal(result.codigo, 0);
  assert.ok(filesInIntegration.includes("a/x.txt"));
  assert.equal(existsSync(worktree), false);
  const { pedido } = fakeReviewer.chamadas[0];
  assert.equal(pedido.modo, "normal");
  assert.deepEqual(pedido.achadosAnteriores, []);
  assert.match(pedido.diff, /\+\+\+ b\/a\/x\.txt/);
  assert.doesNotMatch(pedido.diff, /\u001b\[/, "no color");
  const diffLog = path.join(result.pastaDaExecucao, "logs", "a-t1.diff");
  assert.equal(await readFile(diffLog, "utf8"), pedido.diff);
  assert.match(part.resumo, /review: PASSOU/);
  assert.match(part.resumo, /not checked: carga real/);
});

test("a role with mandatory review goes in adversarial mode", async () => {
  const { fakeReviewer, part } = await run([partA({ papel: "regra" })], { roteiro: scriptOfA(), respostas: [veredito("PASSOU")] });
  assert.equal(fakeReviewer.chamadas[0].pedido.modo, "adversarial");
  assert.equal(part.estado, "pronta");
});

test("FALHOU: a fix by the same adapter with the findings, check again and re-review of the fix's diff only; PASSOU merges", async () => {
  const { part, fake, fakeReviewer, filesInIntegration, result } = await run([partA()], {
    roteiro: scriptOfA({ arquivos: { "a/y.txt": "2" } }),
    respostas: [veredito("FALHOU", [finding]), veredito("PASSOU")],
  });
  assert.equal(part.estado, "pronta");
  assert.deepEqual(fake.estado.correcoes, [[finding]]);
  assert.equal(fakeReviewer.chamadas.length, 2);
  const { pedido } = fakeReviewer.chamadas[1];
  assert.equal(pedido.modo, "re-revisao");
  assert.deepEqual(pedido.achadosAnteriores, [finding]);
  assert.match(pedido.diff, /a\/y\.txt/);
  assert.doesNotMatch(pedido.diff, /a\/x\.txt/, "only the fix's diff");
  assert.ok(filesInIntegration.includes("a/x.txt") && filesInIntegration.includes("a/y.txt"));
  const logs = path.join(result.pastaDaExecucao, "logs");
  assert.ok(existsSync(path.join(logs, "a-t1.diff")) && existsSync(path.join(logs, "a-t1.correcao.diff")), "the fix does not overwrite the first round's diff");
  assert.match(part.resumo, /review: FALHOU\n- a\/x\.txt:3 não valida a entrada/);
  assert.match(part.resumo, /re-review: PASSOU/);
});

test("a fix that changes nothing, or that the re-review does not approve: aguardando-revisao with the branch and worktree kept", async () => {
  const unchanged = await run([partA()], { roteiro: scriptOfA({}), respostas: [veredito("FALHOU", [finding])] });
  assert.equal(unchanged.part.estado, "aguardando-revisao");
  assert.match(unchanged.part.resumo, /fix: changed nothing/);
  assert.equal(unchanged.part.sha, await branchCommit(unchanged), "the sha is the commit recorded before the fix, which is the branch's");
  assert.equal(existsSync(unchanged.worktree), true);
  assert.ok(!unchanged.filesInIntegration.includes("a/x.txt"));

  for (const second of ["FALHOU", "NAO_PROVADO"]) {
    const round = await run([partA()], {
      roteiro: scriptOfA({ arquivos: { "a/y.txt": "2" } }), respostas: [veredito("FALHOU", [finding]), veredito(second, [finding], "tudo")],
    });
    const { part, filesInIntegration } = round;
    assert.equal(part.estado, "aguardando-revisao");
    assert.match(part.resumo, new RegExp(`re-review: ${second}`));
    assert.equal(part.sha, await branchCommit(round), "the sha is the fix's commit, the one re-reviewed");
    assert.ok(!filesInIntegration.includes("a/x.txt"));
  }
});

test("a fix that comes back BLOCKED, with a red check or with an error: blocked or failed, worktree kept", async () => {
  const blocked = await run([partA()], { roteiro: scriptOfA({ status: "BLOQUEADO" }), respostas: [veredito("FALHOU", [finding])] });
  assert.equal(blocked.part.estado, "bloqueada");
  assert.equal(existsSync(blocked.worktree), true);

  const red = await run([partA({ arquivos: ["a/", "FALHA.txt"] })], { roteiro: scriptOfA({ arquivos: { "FALHA.txt": "x" } }), respostas: [veredito("FALHOU", [finding])], });
  assert.equal(red.part.estado, "falhou");
  assert.match(red.part.log, /a-t1\.correcao\.check\.log$/, "the log is the fix's check, not the first round's");
  assert.equal(existsSync(red.worktree), true);

  const withError = await run([partA()], { roteiro: scriptOfA({ lanca: "agy caiu" }), respostas: [veredito("FALHOU", [finding])] });
  assert.equal(withError.part.estado, "falhou");
  assert.match(withError.part.resumo, /agy caiu/);
  assert.match(withError.part.log, /a-t1\.correcao\.agy\.log$/, "the log is the fix's, not the first round's");
});

test("NAO_PROVADO, reviewer error and invalid response: aguardando-revisao with the reason, nothing is merged", async () => {
  const notProven = await run([partA()], { roteiro: scriptOfA(), respostas: [veredito("NAO_PROVADO", [], "não deu para rodar")] });
  assert.equal(notProven.part.estado, "aguardando-revisao");
  assert.match(notProven.part.resumo, /review: NAO_PROVADO[\s\S]*not checked: não deu para rodar/);
  assert.match(notProven.part.sha, SHA);
  assert.ok(!notProven.filesInIntegration.includes("a/x.txt"));
  assert.equal(existsSync(notProven.worktree), true);
  const branch = `soul-agents/${notProven.result.id}/a`;
  const onBranch = await runGit(["show", `refs/heads/${branch}:a/x.txt`], { cwd: notProven.repo.raiz });
  assert.equal(onBranch, "1", "the part's exact branch keeps the recorded work");
  const all = (await runGit(["for-each-ref", "--format=%(refname:short)", "refs/heads/soul-agents/"], { cwd: notProven.repo.raiz })).split("\n");
  assert.ok(all.includes(branch));

  const withError = await run([partA()], { roteiro: scriptOfA(), respostas: [new Error("reviewer fora do ar")] });
  assert.equal(withError.part.estado, "aguardando-revisao");
  assert.match(withError.part.resumo, /reviewer error \(normal\): Error: reviewer fora do ar/);
  assert.match(withError.part.sha, SHA);

  const invalid = await run([partA()], { roteiro: scriptOfA(), respostas: [{ veredito: "TALVEZ" }] });
  assert.equal(invalid.part.estado, "aguardando-revisao");
  assert.match(invalid.part.resumo, /invalid reviewer response/);
  assert.match(invalid.part.sha, SHA);
});

test("a part with no change at all: aguardando-revisao and the reviewer is not even called", async () => {
  const { part, fakeReviewer } = await run([partA()], { roteiro: {}, respostas: [veredito("PASSOU")] });
  assert.equal(part.estado, "aguardando-revisao");
  assert.match(part.resumo, /the part changed nothing/);
  assert.match(part.sha, SHA);
  assert.equal(fakeReviewer.chamadas.length, 0);
});

test("red check in the first round: failed and the reviewer is not called", async () => {
  const { part, fakeReviewer } = await run([partA()], { roteiro: { a: { arquivos: { "FALHA.txt": "x" } } }, respostas: [veredito("PASSOU")] });
  assert.equal(part.estado, "falhou");
  assert.equal(fakeReviewer.chamadas.length, 0);
});

test("interruption during the reviewer: the part is interrupted and nothing is merged", async () => {
  const controller = new AbortController();
  const { part, result, filesInIntegration } = await run([partA()], {
    roteiro: scriptOfA(),
    respostas: [async () => { controller.abort(); throw new Error("abortado"); }],
    sinal: controller.signal,
  });
  assert.equal(part.estado, "falhou");
  assert.match(part.resumo, /^interrupted/);
  assert.equal(result.situacao, "interrompida");
  assert.ok(!filesInIntegration.includes("a/x.txt"));
});

test("interruption during the fix: the part is interrupted", async () => {
  const controller = new AbortController();
  const { part, fakeReviewer } = await run([partA()], {
    roteiro: scriptOfA({ aoRodar: async () => controller.abort() }),
    respostas: [veredito("FALHOU", [finding]), veredito("PASSOU")],
    sinal: controller.signal,
  });
  assert.equal(part.estado, "falhou");
  assert.match(part.resumo, /interrupted/);
  assert.equal(fakeReviewer.chamadas.length, 1);
});

test("plan with revisar: true and no reviewer: refused before creating anything", async () => {
  const repo = await createRepositoryWithCheck();
  repos.push(repo);
  await assert.rejects(
    runPlan({
      plano: testPlan([partA()]),
      raizDoRepo: repo.raiz,
      pastaTemporaria: repo.pastaTemporaria,
      executionsFolder: repo.executionsFolder,
      adaptadores: { gemini: createFakeAdapter().adaptador },
      base: "main",
    }),
    (error) => error instanceof ExecutionError && /no reviewer was configured/.test(error.message) && /a/.test(error.message),
  );
  assert.equal(existsSync(repo.executionsFolder), false);
  assert.equal((await runGit(["branch", "--list", "soul-agents/*"], { cwd: repo.raiz })).trim(), "");
});

const commitAt = (folder, message) =>
  runGit(["-c", "user.name=intruso", "-c", "user.email=intruso@example.com", "commit", "--allow-empty", "-m", message], { cwd: folder });

test("red check after the record: failed, and the recorded commit stays in the record for the resume", async () => {
  const { part } = await run([partA({ arquivos: ["FALHA.txt"] })], { roteiro: { a: { arquivos: { "FALHA.txt": "x" } } }, respostas: [veredito("PASSOU")] });
  assert.equal(part.estado, "falhou");
  assert.match(part.sha, SHA);
});

test("the branch moved after the record (commit during the review): does not merge what was not reviewed; with review it stays aguardando-revisao", async () => {
  const { part, filesInIntegration, worktree, result, repo } = await run([partA()], {
    roteiro: scriptOfA(),
    respostas: [async (_request, { pasta }) => { await commitAt(pasta, "depois do record"); return veredito("PASSOU"); }],
  });
  assert.equal(part.estado, "aguardando-revisao");
  assert.match(part.resumo, /not merged: the branch soul-agents\/.* is at/);
  assert.match(part.sha, SHA);
  assert.ok(!filesInIntegration.includes("a/x.txt"));
  assert.equal(existsSync(worktree), true);
  assert.ok((await runGit(["branch", "--list", `soul-agents/${result.id}/a`], { cwd: repo.raiz })).includes(`soul-agents/${result.id}/a`));
});

test("the branch moved after the record on a part without review: failed, worktree kept", async () => {
  const runCheck = async (data) => {
    const result = await realCheck(data);
    await commitAt(data.cwd, "commit de processo que sobrou");
    return result;
  };
  const { part, filesInIntegration, worktree } = await run([writerPart("a")], { roteiro: scriptOfA(), respostas: [], runCheck });
  assert.equal(part.estado, "falhou");
  assert.match(part.resumo, /not merged/);
  assert.ok(!filesInIntegration.includes("a/x.txt"));
  assert.equal(existsSync(worktree), true);
});

test("before the fix the worktree returns to the recorded state: the junk the first check left does not become out of scope", async () => {
  const { part, filesInIntegration, fake } = await run([partA({ arquivos: ["a/", "SUJA.txt"] })], {
    roteiro: scriptOfA({ arquivos: { "a/y.txt": "2" } }),
    respostas: [veredito("FALHOU", [finding]), veredito("PASSOU")],
  });
  assert.equal(fake.estado.correcoes.length, 1);
  assert.equal(part.estado, "pronta", part.resumo);
  assert.ok(!filesInIntegration.includes("lixo.tmp"));
});

test("part already recorded (no new commit from the executor): the review runs and the recorded commit is merged", async () => {
  const recordBefore = async (folder) => {
    const base = (await runGit(["rev-parse", "HEAD"], { cwd: folder })).trim();
    await mkdir(path.join(folder, "a"), { recursive: true });
    await writeFile(path.join(folder, "a/x.txt"), "1");
    await recordPartWork({ pasta: folder, base, arquivos: ["a/"], mensagem: "part a\n\nFaça a." });
  };
  const { part, fakeReviewer, filesInIntegration } = await run([partA()], {
    roteiro: { a: { aoRodar: recordBefore } }, respostas: [veredito("PASSOU")],
  });
  assert.equal(fakeReviewer.chamadas.length, 1);
  assert.equal(part.estado, "pronta");
  assert.ok(filesInIntegration.includes("a/x.txt"));
});

test("only the blocking findings go to the fix and to the re-review; the others stay in the summary as observations", async () => {
  const { part, fake, fakeReviewer } = await run([partA()], {
    roteiro: scriptOfA({ arquivos: { "a/y.txt": "2" } }),
    respostas: [veredito("FALHOU", [finding, observation]), veredito("PASSOU", [observation], "carga")],
  });
  assert.deepEqual(fake.estado.correcoes, [[finding]]);
  assert.deepEqual(fakeReviewer.chamadas[1].pedido.achadosAnteriores, [finding]);
  assert.match(part.resumo, /- observation: a\/x\.txt nome pouco claro/);
  assert.equal(part.estado, "pronta", "PASSOU with an observation and naoConferido passes");
});

test("PASSOU with a blocking finding, or FALHOU with none: invalid response, aguardando-revisao, nothing merged", async () => {
  for (const response of [veredito("PASSOU", [finding]), veredito("FALHOU", [observation])]) {
    const { part, filesInIntegration, fake } = await run([partA()], { roteiro: scriptOfA(), respostas: [response] });
    assert.equal(part.estado, "aguardando-revisao");
    assert.match(part.resumo, /invalid reviewer response/);
    assert.ok(!filesInIntegration.includes("a/x.txt"));
    assert.deepEqual(fake.estado.correcoes, []);
  }
});
