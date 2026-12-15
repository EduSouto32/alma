import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { after, before, test } from "node:test";
import { createWorktree } from "../worktrees/createWorktree.mjs";
import { runGit } from "../worktrees/runGit.mjs";
import { rendezvousOf } from "./rendezvousForTest.mjs";
import { ExecutionError } from "./executionError.mjs";
import { runPlan } from "./runPlan.mjs";
import { writeRecord } from "./writeRecord.mjs";
import { runCheck as realCheck } from "./runCheck.mjs";
import { createFakeAdapter, createFakeReviewer, createRepositoryWithCheck, writerPart, readerPart, testPlan, veredito } from "./executionForTest.mjs";
import { readRecord } from "./readRecord.mjs";

const repos = [];
after(() => Promise.all(repos.map((repo) => repo.limpar())));

async function run(parts, { roteiro, cota = "normal", aoCriarRepositorio, ...opcoes } = {}) {
  const repo = await createRepositoryWithCheck();
  repos.push(repo);
  aoCriarRepositorio?.(repo);
  const fake = createFakeAdapter(roteiro);
  const mainBefore = (await runGit(["rev-parse", "main"], { cwd: repo.raiz })).trim();
  const result = await runPlan({
    plano: testPlan(parts),
    raizDoRepo: repo.raiz,
    pastaTemporaria: repo.pastaTemporaria,
    executionsFolder: repo.executionsFolder,
    adaptadores: { gemini: fake.adaptador, implementer: fake.adaptador },
    base: "main",
    lerCota: async () => cota,
    reviewer: createFakeReviewer().reviewer,
    ...opcoes,
  });
  const record = await readRecord(result.pastaDaExecucao);
  const states = Object.fromEntries(record.partes.map((part) => [part.id, part.estado]));
  const filesInIntegration = (await runGit(["ls-tree", "-r", "--name-only", result.branchDaIntegracao], { cwd: repo.raiz })).split("\n");
  const mainAfter = (await runGit(["rev-parse", "main"], { cwd: repo.raiz })).trim();
  return { repo, fake, result, record, states, filesInIntegration, mainIntact: mainBefore === mainAfter };
}

test("two waves: merges the parts into the integration, runs the final check and leaves main intact", async () => {
  const { result, states, filesInIntegration, record, mainIntact, repo } = await run(
    [writerPart("a"), writerPart("b", { dependeDe: ["a"] })],
    { roteiro: { a: { arquivos: { "a/x.txt": "1" } }, b: { arquivos: { "b/y.txt": "2" } } } },
  );
  assert.equal(result.codigo, 0);
  assert.equal(result.situacao, "concluida");
  assert.deepEqual(states, { a: "pronta", b: "pronta" });
  assert.ok(filesInIntegration.includes("a/x.txt") && filesInIntegration.includes("b/y.txt"));
  assert.equal(record.checkFinal.verde, true);
  assert.equal(record.integracao.branch, result.branchDaIntegracao);
  assert.equal(mainIntact, true);
  assert.equal(existsSync(path.join(path.dirname(repo.raiz), "repo.worktrees", result.id, "a")), false, "the worktree of a ready part is removed");
});

test("respects the maximum of parts running at the same time", async () => {
  const parts = Array.from({ length: 6 }, (_, i) => readerPart(`p${i}`));
  const meeting = rendezvousOf(3);
  const roteiro = Object.fromEntries(parts.map((part) => [part.id, { aoRodar: meeting }]));
  const { fake, result } = await run(parts, { roteiro, maximoSimultaneo: 3 });
  assert.equal(result.codigo, 0);
  assert.equal(fake.estado.maximoSimultaneo, 3);
});

test("without an explicit limit, runs up to 8 at the same time", async () => {
  const parts = Array.from({ length: 10 }, (_, i) => readerPart(`p${i}`));
  const meeting = rendezvousOf(8);
  const roteiro = Object.fromEntries(parts.map((part) => [part.id, { aoRodar: meeting }]));
  const { fake } = await run(parts, { roteiro });
  assert.equal(fake.estado.maximoSimultaneo, 8);
});

test("a part that touches files out of scope fails, does not enter the integration and keeps its worktree", async () => {
  const { states, result, filesInIntegration, record, repo } = await run(
    [writerPart("a")],
    { roteiro: { a: { arquivos: { "a/x.txt": "1", "fora.txt": "2" } } } },
  );
  assert.equal(result.codigo, 1);
  assert.equal(states.a, "falhou");
  assert.match(record.partes[0].resumo, /fora\.txt/);
  assert.equal(filesInIntegration.includes("a/x.txt"), false);
  assert.equal(existsSync(path.join(path.dirname(repo.raiz), "repo.worktrees", result.id, "a")), true);
});

test("red check in the part's worktree: fails, with the check's log", async () => {
  const { states, record, filesInIntegration } = await run(
    [writerPart("a", { arquivos: ["FALHA.txt"] })],
    { roteiro: { a: { arquivos: { "FALHA.txt": "x" } } } },
  );
  assert.equal(states.a, "falhou");
  assert.match(record.partes[0].resumo, /the check exited with code 1/);
  assert.match(await readFile(record.partes[0].log, "utf8"), /node verificar\.mjs/);
  assert.equal(filesInIntegration.includes("FALHA.txt"), false);
});

test("a part with revisar waits for review, with its branch kept, and the dependent one is blocked", async () => {
  const { states, result, repo, filesInIntegration } = await run(
    [writerPart("a", { revisar: true }), writerPart("b", { dependeDe: ["a"] })],
    { roteiro: { a: { arquivos: { "a/x.txt": "1" } } } },
  );
  assert.deepEqual(states, { a: "aguardando-revisao", b: "bloqueada" });
  assert.equal(result.codigo, 1);
  assert.equal(filesInIntegration.includes("a/x.txt"), false);
  const branches = await runGit(["branch", "--list", `soul-agents/${result.id}/a`], { cwd: repo.raiz });
  assert.notEqual(branches.trim(), "");
});

test("the agent's BLOQUEADO status blocks the part and, in cascade, the ones depending on it", async () => {
  const { states, record } = await run(
    [writerPart("a"), writerPart("b", { dependeDe: ["a"] }), writerPart("c", { dependeDe: ["b"] })],
    { roteiro: { a: { status: "FALTA_CONTEXTO" } } },
  );
  assert.deepEqual(states, { a: "bloqueada", b: "bloqueada", c: "bloqueada" });
  assert.match(record.partes[0].resumo, /FALTA_CONTEXTO/);
  assert.match(record.partes[1].resumo, /"a" \(bloqueada\)/);
});

test("an adapter error fails the part and the execution goes on with the independent ones", async () => {
  const { states, result } = await run(
    [writerPart("a"), writerPart("b")],
    { roteiro: { a: { lanca: "agy quebrou" }, b: { arquivos: { "b/y.txt": "2" } } } },
  );
  assert.deepEqual(states, { a: "falhou", b: "pronta" });
  assert.equal(result.codigo, 1);
});

test("a read-only part that changed a file fails", async () => {
  const { states } = await run([readerPart("a")], { roteiro: { a: { semPedido: ["x.js"] } } });
  assert.equal(states.a, "falhou");
});

/** One fake adapter per executor, to know who ran each part. */
function oneAdapterPerExecutor(roteiro) {
  const fakes = Object.fromEntries(["gemini", "opencode", "implementer"].map((executor) => [executor, createFakeAdapter(roteiro)]));
  const perExecutor = (read) => Object.fromEntries(Object.entries(fakes).map(([executor, fake]) => [executor, read(fake)]));
  return {
    adaptadores: perExecutor((fake) => fake.adaptador),
    calls: () => perExecutor((fake) => [...fake.estado.chamadas].sort()),
  };
}

const whoRan = (record) => record.partes.map((part) => [part.id, part.executor, part.motivoDaTroca]);
const explorations = () => [readerPart("a"), readerPart("b"), readerPart("c")];

test("explore is split between gemini and opencode, without counting as a switch", async () => {
  const { adaptadores, calls } = oneAdapterPerExecutor();
  const notices = [];
  const { result, record } = await run(explorations(), { adaptadores, avisar: (line) => notices.push(line) });
  assert.equal(result.codigo, 0);
  assert.deepEqual(calls(), { gemini: ["a", "c"], opencode: ["b"], implementer: [] });
  assert.deepEqual(whoRan(record), [["a", "gemini", null], ["b", "opencode", null], ["c", "gemini", null]]);
  assert.ok(notices.includes("b: rodando"), notices.join("\n"));
});

test("Gemini at the limit: explore goes to opencode, with the record and the switch notice", async () => {
  const { adaptadores, calls } = oneAdapterPerExecutor();
  const notices = [];
  const { result, record } = await run(explorations(), { adaptadores, cota: "gemini-no-limite", avisar: (line) => notices.push(line) });
  assert.equal(result.codigo, 0);
  assert.deepEqual(calls(), { gemini: [], opencode: ["a", "b", "c"], implementer: [] });
  const switchReason = "Gemini at the quota limit";
  assert.deepEqual(whoRan(record), [["a", "opencode", switchReason], ["b", "opencode", null], ["c", "opencode", switchReason]]);
  assert.ok(notices.includes(`a: rodando with opencode (${switchReason})`), notices.join("\n"));
  assert.ok(notices.includes("b: rodando"), "whoever already was with opencode did not switch");
});

test("Gemini at the limit: the writing part goes to implementer, and Claude's part in the same wave runs", async () => {
  const { adaptadores, calls } = oneAdapterPerExecutor({ a: { arquivos: { "a/x.txt": "1" } } });
  const notices = [];
  const { record, states, filesInIntegration } = await run(
    [writerPart("a"), writerPart("b", { papel: "regra", revisar: true, arquivos: ["b/"] })],
    { adaptadores, cota: "gemini-no-limite", avisar: (line) => notices.push(line) },
  );
  assert.deepEqual(calls(), { gemini: [], opencode: [], implementer: ["a", "b"] });
  assert.deepEqual(states, { a: "pronta", b: "aguardando-revisao" });
  assert.ok(filesInIntegration.includes("a/x.txt"));
  assert.deepEqual(whoRan(record), [["a", "implementer", "Gemini at the quota limit"], ["b", "implementer", null]]);
  assert.ok(notices.includes("a: rodando with implementer (Gemini at the quota limit)"), notices.join("\n"));
});

test("the fix requested by the reviewer uses the same executor as the attempt", async () => {
  const { adaptadores, calls } = oneAdapterPerExecutor({ a: { arquivos: { "a/x.txt": "1" }, correcao: { arquivos: { "a/y.txt": "2" } } } });
  const finding = { arquivo: "a/x.txt", linha: 1, defeito: "não valida", correcao: "validar", bloqueia: true };
  const { states } = await run([writerPart("a", { revisar: true })], {
    adaptadores, cota: "gemini-no-limite", reviewer: createFakeReviewer([veredito("FALHOU", [finding]), veredito("PASSOU")]).reviewer,
  });
  assert.equal(states.a, "pronta");
  assert.deepEqual(calls(), { gemini: [], opencode: [], implementer: ["a", "a"] });
});

test("Claude at the limit: the rule part waits with the reason and the rest runs", async () => {
  const { adaptadores, calls } = oneAdapterPerExecutor();
  const notices = [];
  const { result, record, states } = await run(
    [readerPart("a"), writerPart("b", { papel: "regra", revisar: true, arquivos: ["b/"] })],
    { adaptadores, cota: "claude-no-limite", avisar: (line) => notices.push(line) },
  );
  assert.equal(result.codigo, 3);
  assert.equal(result.situacao, "parou-pela-cota");
  assert.deepEqual(states, { a: "pronta", b: "pendente" });
  assert.deepEqual(calls(), { gemini: ["a"], opencode: [], implementer: [] });
  assert.equal(partOf(record, "b").resumo, "Claude at the quota limit, and the part requires review");
  assert.ok(notices.some((line) => /b \(Claude at the quota limit, and the part requires review\)/.test(line)), notices.join("\n"));
});

test("both at the limit: nothing runs, not even what would go to opencode, and nothing switches", async () => {
  const { adaptadores, calls } = oneAdapterPerExecutor();
  const { result, record } = await run([readerPart("a"), readerPart("b"), writerPart("c")], { adaptadores, cota: "os-dois-no-limite" });
  assert.equal(result.codigo, 3);
  assert.deepEqual(calls(), { gemini: [], opencode: [], implementer: [] });
  for (const part of record.partes) {
    assert.deepEqual(
      [part.estado, part.resumo, part.executor, part.motivoDaTroca, part.tentativas],
      ["pendente", "Claude and Gemini are at the quota limit", null, null, 0],
    );
  }
});

test("--seguir-no-limite splits as always, without switching or reading the quota", async () => {
  const { adaptadores, calls } = oneAdapterPerExecutor();
  const { result, record } = await run([readerPart("a"), readerPart("b"), writerPart("c")], {
    adaptadores, seguirNoLimite: true, lerCota: async () => assert.fail("should not read the quota"),
  });
  assert.equal(result.codigo, 0);
  assert.deepEqual(calls(), { gemini: ["a", "c"], opencode: ["b"], implementer: [] });
  assert.deepEqual(whoRan(record), [["a", "gemini", null], ["b", "opencode", null], ["c", "gemini", null]]);
});

test("only Claude at the limit does not hold a Gemini part without review", async () => {
  const { result } = await run([readerPart("a")], { cota: "claude-no-limite" });
  assert.equal(result.codigo, 0);
});

test("Claude at the limit holds the Gemini part with revisar: true", async () => {
  const { result, states, fake } = await run([writerPart("a", { revisar: true })], { cota: "claude-no-limite" });
  assert.equal(result.codigo, 3);
  assert.equal(states.a, "pendente");
  assert.deepEqual(fake.estado.chamadas, []);
});

test("without the reserve's adapter, the Gemini part waits and Claude's part in the same wave runs", async () => {
  const { result, states } = await run(
    [readerPart("a"), writerPart("b", { papel: "regra", revisar: true, arquivos: ["b/"] })],
    { cota: "gemini-no-limite" },
  );
  assert.equal(states.a, "pendente");
  assert.equal(states.b, "aguardando-revisao");
  assert.equal(result.codigo, 1, "Claude's part awaits review: incomplete outweighs parou-pela-cota");
});

test("whoever depends on a part pending by quota also stays pending, and whoever does not goes on in the next waves", async () => {
  const { result, states } = await run(
    [readerPart("a"), readerPart("b", { dependeDe: ["a"] }), writerPart("c", { papel: "regra", revisar: true, arquivos: ["c/"] }), readerPart("d", { dependeDe: ["c"] })],
    { cota: "gemini-no-limite" },
  );
  assert.equal(result.codigo, 1);
  assert.equal(states.a, "pendente");
  assert.equal(states.b, "pendente");
  assert.equal(states.c, "aguardando-revisao");
  assert.equal(states.d, "bloqueada");
});

test("a failure in one part and another stopped by quota: incomplete, code 1", async () => {
  const { result, states } = await run(
    [readerPart("a"), writerPart("b", { papel: "regra", revisar: true, arquivos: ["b/"] })],
    { cota: "claude-no-limite", roteiro: { a: { semPedido: ["x.js"] } } },
  );
  assert.equal(states.a, "falhou");
  assert.equal(states.b, "pendente");
  assert.equal(result.situacao, "incompleta");
  assert.equal(result.codigo, 1);
});

test("dependency on one that failed and one pending by quota: blocked, not pending", async () => {
  const { states } = await run(
    [readerPart("a"), writerPart("b", { papel: "regra", revisar: true, arquivos: ["b/"] }), readerPart("c", { dependeDe: ["a", "b"] })],
    { cota: "claude-no-limite", roteiro: { a: { semPedido: ["x.js"] } } },
  );
  assert.equal(states.c, "bloqueada");
});

test("--seguir-no-limite goes on with Gemini at the limit and is recorded in the record", async () => {
  const { result, record } = await run([readerPart("a")], { cota: "os-dois-no-limite", seguirNoLimite: true });
  assert.equal(result.codigo, 0);
  assert.equal(record.seguirNoLimite, true);
});

test("the quota is read before each wave: stops at the second if Gemini reached the limit", async () => {
  const decisions = ["normal", "gemini-no-limite"];
  const { result, states } = await run(
    [readerPart("a"), readerPart("b", { dependeDe: ["a"] })],
    { lerCota: async () => decisions.shift() },
  );
  assert.equal(result.codigo, 3);
  assert.deepEqual(states, { a: "pronta", b: "pendente" });
});

test("refuses a plan with a part whose executor has no adapter, before creating anything", async () => {
  const repo = await createRepositoryWithCheck();
  repos.push(repo);
  await assert.rejects(
    runPlan({
      plano: testPlan([{ ...writerPart("a"), papel: "regra", revisar: true }]),
      raizDoRepo: repo.raiz,
      pastaTemporaria: repo.pastaTemporaria,
      executionsFolder: repo.executionsFolder,
      adaptadores: { gemini: async () => assert.fail("should not run") },
      base: "main",
    }),
    (error) => error instanceof ExecutionError && /implementer/.test(error.message),
  );
  assert.equal(existsSync(repo.executionsFolder), false);
  assert.equal((await runGit(["branch", "--list", "soul-agents/*"], { cwd: repo.raiz })).trim(), "");
});

test("refuses an invalid plan", async () => {
  const repo = await createRepositoryWithCheck();
  repos.push(repo);
  await assert.rejects(
    runPlan({
      plano: { formato: 1 }, raizDoRepo: repo.raiz, pastaTemporaria: repo.pastaTemporaria,
      executionsFolder: repo.executionsFolder, adaptadores: { gemini: async () => {} },
    }),
    /invalid plan/,
  );
});

const partOf = (record, id) => record.partes.find((part) => part.id === id);

test("the part's commit has a short subject and the task in the body", async () => {
  const { repo, result } = await run([writerPart("a", { tarefa: "Faça a tela.\nCom detalhes." })], { roteiro: { a: { arquivos: { "a/x.txt": "1" } } } });
  const message = await runGit(["log", "-1", "--format=%B", `${result.branchDaIntegracao}^2`], { cwd: repo.raiz });
  assert.equal(message.split("\n")[0], "parte a");
  assert.match(message, /Faça a tela\.\nCom detalhes\./);
});

test("red final check (parts pass alone, not together): incomplete, code 1, the check's worktree kept", async () => {
  const { result, record, states, repo } = await run(
    [writerPart("a", { arquivos: ["F1.txt"] }), writerPart("b", { arquivos: ["F2.txt"] })],
    { roteiro: { a: { arquivos: { "F1.txt": "1" } }, b: { arquivos: { "F2.txt": "2" } } } },
  );
  assert.deepEqual(states, { a: "pronta", b: "pronta" });
  assert.equal(result.codigo, 1);
  assert.equal(result.situacao, "incompleta");
  assert.equal(record.checkFinal.verde, false);
  assert.match(record.checkFinal.motivo, /the check exited with code 1/);
  assert.ok(result.notas.some((note) => /^final check: worktree of the final check kept at /.test(note)));
  assert.equal(existsSync(path.join(path.dirname(repo.raiz), "repo.worktrees", result.id, "check-final")), true);
});

test("a check that leaves a new file in the worktree: the worktree stays and the list of leftovers goes to the summary, the notes and the record", async () => {
  const { result, record, states } = await run(
    [writerPart("a", { arquivos: ["SUJA.txt"] })],
    { roteiro: { a: { arquivos: { "SUJA.txt": "x" } } } },
  );
  assert.equal(states.a, "pronta");
  assert.equal(result.codigo, 0);
  assert.match(partOf(record, "a").resumo, /worktree kept for inspection[\s\S]*lixo\.tmp/);
  assert.ok(result.notas.some((note) => note.startsWith("a: ") && note.includes("lixo.tmp")));
  assert.ok(result.notas.some((note) => note.startsWith("final check: ") && note.includes("lixo.tmp")));
  assert.deepEqual(record.notas, result.notas);
});

test("merge conflict: the part fails with the conflict, the branch and the worktree stay, and the other goes on", async () => {
  let testRepo;
  const conflict = async () => {
    const root = testRepo.raiz;
    const git = (...args) => runGit(args, { cwd: root });
    const branch = (await git("branch", "--list", "soul-agents/*/_integracao", "--format=%(refname:short)")).trim();
    const folder = path.join(path.dirname(root), "conflito");
    await git("worktree", "add", folder, branch);
    const inFolder = (...args) => runGit(["-c", "user.name=t", "-c", "user.email=t@t", ...args], { cwd: folder });
    await mkdir(path.join(folder, "b"), { recursive: true });
    await writeFile(path.join(folder, "b", "y.txt"), "de fora\n");
    await inFolder("add", ".");
    await inFolder("commit", "-m", "mudança de fora");
    await git("worktree", "remove", folder);
  };
  const { states, record, result } = await run(
    [writerPart("a"), writerPart("b")],
    {
      roteiro: { a: { arquivos: { "a/x.txt": "1" } }, b: { arquivos: { "b/y.txt": "meu\n" }, aoRodar: conflict } },
      aoCriarRepositorio: (repo) => { testRepo = repo; },
    },
  );
  assert.deepEqual(states, { a: "pronta", b: "falhou" });
  assert.match(partOf(record, "b").resumo, /MergeConflictError: .*conflicts with .*b\/y\.txt/);
  assert.equal(result.codigo, 1);
});

test("failure to write the outcome: the part becomes falhou, the ones running finish, no new one starts and the record closes with code 1", async () => {
  const gravar = async (folder, record) => {
    if (record.partes.find((part) => part.id === "a").estado === "pronta") throw new Error("disco cheio");
    return writeRecord(folder, record);
  };
  const { result, record, states, fake } = await run(
    [readerPart("a"), readerPart("b", { }), readerPart("c", { dependeDe: ["a"] })],
    { roteiro: { b: { espera: 400 } }, gravar },
  );
  assert.equal(result.codigo, 1);
  assert.equal(result.situacao, "incompleta");
  assert.match(result.motivo, /infrastructure error:.*disco cheio/);
  assert.deepEqual(states, { a: "falhou", b: "pronta", c: "pendente" });
  assert.match(partOf(record, "a").resumo, /infrastructure error/);
  assert.equal(record.situacao, "incompleta");
  assert.ok(record.fim);
  assert.ok(!fake.estado.chamadas.includes("c"));
  assert.equal(record.checkFinal, null);
});

test("a passing write failure is retried and the part ends pronta", async () => {
  let failures = 2;
  const gravar = async (folder, record) => {
    if (record.partes[0].estado === "pronta" && failures-- > 0) throw new Error("travado");
    return writeRecord(folder, record);
  };
  const { result, states } = await run([readerPart("a")], { gravar });
  assert.equal(states.a, "pronta");
  assert.equal(result.codigo, 0);
});

test("the quota read that throws in the second wave closes the record as incomplete, without starting new parts", async () => {
  const decisions = ["normal"];
  const lerCota = async () => { if (decisions.length === 0) throw new Error("cota fora do ar"); return decisions.shift(); };
  const { result, states, record, fake } = await run(
    [readerPart("a"), readerPart("b", { dependeDe: ["a"] })],
    { lerCota },
  );
  assert.equal(result.codigo, 1);
  assert.equal(result.situacao, "incompleta");
  assert.match(record.motivo, /cota fora do ar/);
  assert.deepEqual(states, { a: "pronta", b: "pendente" });
  assert.deepEqual(fake.estado.chamadas, ["a"]);
});

test("a base that does not exist is refused before creating anything", async () => {
  const repo = await createRepositoryWithCheck();
  repos.push(repo);
  await assert.rejects(
    runPlan({
      plano: testPlan([readerPart("a")]), raizDoRepo: repo.raiz, pastaTemporaria: repo.pastaTemporaria,
      executionsFolder: repo.executionsFolder, adaptadores: { gemini: async () => {} }, base: "nao-existe",
    }),
    (error) => error instanceof ExecutionError && /invalid base/.test(error.message),
  );
  assert.equal(existsSync(repo.executionsFolder), false);
});

test("aborted signal: kills the adapter and the check in progress, records the parts as interrupted and the execution as interrupted", async () => {
  const controller = new AbortController();
  const runCheck = (data) => {
    setTimeout(() => controller.abort(), 500);
    return realCheck(data);
  };
  const start = Date.now();
  const { result, record, states, fake } = await run(
    [
      writerPart("a", { arquivos: ["LENTA.txt"] }),
      readerPart("b"),
      readerPart("c", { dependeDe: ["a"] }),
    ],
    { roteiro: { a: { arquivos: { "LENTA.txt": "x" } }, b: { espera: 20_000 } }, sinal: controller.signal, runCheck },
  );
  assert.ok(Date.now() - start < 25_000, "did not wait for the check's 30 s nor the adapter's 20 s");
  assert.equal(result.codigo, 1);
  assert.equal(result.situacao, "interrompida");
  assert.equal(record.motivo, "interrupted by signal");
  assert.deepEqual(states, { a: "falhou", b: "falhou", c: "pendente" });
  assert.equal(partOf(record, "a").resumo, "interrupted");
  assert.match(partOf(record, "b").resumo, /^interrupted \(Error: /);
  assert.equal(record.checkFinal, null);
  assert.ok(!fake.estado.chamadas.includes("c"));
});

test("signal already aborted at the start: no part runs and the execution stays interrupted", async () => {
  const { result, states, fake } = await run([readerPart("a")], { sinal: AbortSignal.abort() });
  assert.equal(result.situacao, "interrompida");
  assert.equal(states.a, "pendente");
  assert.deepEqual(fake.estado.chamadas, []);
});

test("interrupted before a part of the wave starts: its worktree leaves and the part stays pending", async () => {
  const controller = new AbortController();
  const { repo, result, states } = await run([readerPart("a"), readerPart("b")], {
    roteiro: { a: { aoRodar: async () => controller.abort() } }, maximoSimultaneo: 1, sinal: controller.signal,
  });
  const worktrees = path.join(path.dirname(repo.raiz), "repo.worktrees", result.id);
  assert.deepEqual(states, { a: "falhou", b: "pendente" });
  assert.equal(existsSync(path.join(worktrees, "a")), true, "the one of whoever was running stays for inspection");
  assert.equal(existsSync(path.join(worktrees, "b")), false);
});

test("write failure in the middle of the wave: the worktree of whoever did not start leaves", async () => {
  const gravar = async (folder, record) => {
    if (record.partes[0].estado === "pronta") throw new Error("disco cheio");
    return writeRecord(folder, record);
  };
  const { repo, result, states } = await run([readerPart("a"), readerPart("b")], { gravar, maximoSimultaneo: 1 });
  assert.equal(states.b, "pendente");
  assert.equal(existsSync(path.join(path.dirname(repo.raiz), "repo.worktrees", result.id, "b")), false);
});

test("the part stopped by quota records the reason in the summary and stays pending, without an attempt", async () => {
  const { record } = await run(
    [readerPart("a"), readerPart("b", { dependeDe: ["a"] }), readerPart("c", { dependeDe: ["b"] })],
    { cota: "gemini-no-limite" },
  );
  const [a, b, c] = ["a", "b", "c"].map((id) => record.partes.find((part) => part.id === id));
  assert.deepEqual([a.estado, b.estado, c.estado], ["pendente", "pendente", "pendente"]);
  assert.equal(a.resumo, "Gemini at the quota limit, and the reserve opencode is unavailable");
  assert.match(b.resumo, /waits for "a", pending because of the quota/);
  assert.match(c.resumo, /waits for "b", pending because of the quota/);
  assert.deepEqual([a.tentativas, b.tentativas, c.tentativas], [0, 0, 0]);
});

test("the quota that could not be read in the first wave: incomplete, no adapter called and the record closed", async () => {
  const { result, fake, record, states } = await run([readerPart("a")], {
    lerCota: async () => { throw new Error("cota fora do ar"); },
  });
  assert.equal(result.codigo, 1);
  assert.deepEqual(fake.estado.chamadas, []);
  assert.equal(record.situacao, "incompleta");
  assert.match(record.motivo, /cota fora do ar/);
  assert.ok(record.fim);
  assert.equal(states.a, "pendente");
});

test("with --seguir-no-limite the quota is not even read", async () => {
  let reads = 0;
  await run([readerPart("a")], { seguirNoLimite: true, lerCota: async () => { reads++; return "os-dois-no-limite"; } });
  assert.equal(reads, 0);
});

test("a whole wave blocked by a failed dependency: the quota is not read again", async () => {
  let reads = 0;
  const { states } = await run([readerPart("a"), readerPart("b", { dependeDe: ["a"] })], {
    roteiro: { a: { semPedido: ["x.js"] } }, lerCota: async () => { reads++; return "normal"; },
  });
  assert.deepEqual(states, { a: "falhou", b: "bloqueada" });
  assert.equal(reads, 1);
});

test("a whole wave postponed by a pending dependency: the quota is not read again", async () => {
  let reads = 0;
  const { states } = await run([readerPart("a"), readerPart("b", { dependeDe: ["a"] })], {
    lerCota: async () => { reads++; return "gemini-no-limite"; },
  });
  assert.deepEqual(states, { a: "pendente", b: "pendente" });
  assert.equal(reads, 1);
});

test("a two-wave plan reads the quota exactly once per wave", async () => {
  const events = [];
  const onRun = (id) => () => { events.push(id); };
  const { result, states } = await run(
    [readerPart("a"), readerPart("b"), readerPart("c", { dependeDe: ["a"] }), readerPart("d", { dependeDe: ["b"] })],
    {
      roteiro: { a: { aoRodar: onRun("a") }, b: { aoRodar: onRun("b") }, c: { aoRodar: onRun("c") }, d: { aoRodar: onRun("d") } },
      lerCota: async () => { events.push("cota"); return "normal"; },
    },
  );
  assert.equal(result.codigo, 0);
  assert.deepEqual(states, { a: "pronta", b: "pronta", c: "pronta", d: "pronta" });
  assert.equal(events.filter((event) => event === "cota").length, 2);
  assert.equal(events[0], "cota");
  assert.deepEqual(events.slice(1, 3).sort(), ["a", "b"]);
  assert.equal(events[3], "cota");
  assert.deepEqual(events.slice(4).sort(), ["c", "d"]);
});

test("interruption after a part postponed by quota: interrupted, not parou-pela-cota", async () => {
  const controller = new AbortController();
  const { result, states } = await run(
    [readerPart("a"), writerPart("c", { papel: "regra", revisar: true, arquivos: ["c/"] }), readerPart("d", { dependeDe: ["c"] })],
    { cota: "gemini-no-limite", sinal: controller.signal, roteiro: { c: { aoRodar: async () => controller.abort() } } },
  );
  assert.equal(states.a, "pendente");
  assert.equal(states.d, "pendente");
  assert.equal(result.situacao, "interrompida");
  assert.equal(result.codigo, 1);
});

test("writes the plan to plano.json before the first record, and the record carries each part's worktree and sha", async () => {
  const parts = [writerPart("a")];
  const { result, record } = await run(parts, { roteiro: { a: { arquivos: { "a/x.txt": "1" } } } });
  assert.deepEqual(JSON.parse(await readFile(path.join(result.pastaDaExecucao, "plano.json"), "utf8")), testPlan(parts));
  const part = record.partes[0];
  assert.equal(part.worktree.tentativa, 1);
  assert.equal(part.worktree.branch, `soul-agents/${result.id}/a`);
  assert.match(part.sha, /^[0-9a-f]{40}$/);
});

test("worktree left behind by a dead process (no record) is not reused: the part uses the next attempt", async () => {
  const repo = await createRepositoryWithCheck();
  repos.push(repo);
  const id = "20260105-030409-a1b2";
  const leftover = await createWorktree({ raizDoRepo: repo.raiz, pastaTemporaria: repo.pastaTemporaria, execucao: id, parte: "a", base: "main" });
  const fake = createFakeAdapter({ a: { arquivos: { "a/x.txt": "1" } } });
  const result = await runPlan({
    plano: testPlan([writerPart("a")]), raizDoRepo: repo.raiz, pastaTemporaria: repo.pastaTemporaria,
    executionsFolder: repo.executionsFolder, adaptadores: { gemini: fake.adaptador, implementer: fake.adaptador },
    base: "main", lerCota: async () => "normal", gerarId: () => id, reviewer: createFakeReviewer().reviewer,
  });
  const record = await readRecord(result.pastaDaExecucao);
  assert.equal(result.codigo, 0);
  assert.equal(record.partes[0].worktree.tentativa, 2);
  assert.equal(record.partes[0].worktree.branch, `soul-agents/${id}/a.2`);
  assert.equal(existsSync(leftover.pasta), true, "the leftover worktree stays where it was");
  assert.equal(existsSync(`${leftover.pasta}.2`), false, "the one from attempt 2 left after the merge");
});

test("leftover of the final check from a dead process is not reused: the check runs in the next attempt and only that one is removed", async () => {
  const repo = await createRepositoryWithCheck();
  repos.push(repo);
  const id = "20260105-030409-c3d4";
  const leftover = await createWorktree({ raizDoRepo: repo.raiz, pastaTemporaria: repo.pastaTemporaria, execucao: id, parte: "check-final", base: "main" });
  const fake = createFakeAdapter({ a: { arquivos: { "a/x.txt": "1" } } });
  const result = await runPlan({
    plano: testPlan([writerPart("a")]), raizDoRepo: repo.raiz, pastaTemporaria: repo.pastaTemporaria,
    executionsFolder: repo.executionsFolder, adaptadores: { gemini: fake.adaptador, implementer: fake.adaptador },
    base: "main", lerCota: async () => "normal", gerarId: () => id, reviewer: createFakeReviewer().reviewer,
  });
  assert.equal(result.codigo, 0);
  assert.equal(existsSync(leftover.pasta), true);
  assert.equal(existsSync(`${leftover.pasta}.2`), false);
});
