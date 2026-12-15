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
import { runCheck as rodarCheckReal } from "./runCheck.mjs";

const repos = [];
after(() => Promise.all(repos.map((repo) => repo.limpar())));

const achado = { arquivo: "a/x.txt", linha: 3, defeito: "não valida a entrada", correcao: "validar", bloqueia: true };
const observacao = { arquivo: "a/x.txt", linha: null, defeito: "nome pouco claro", correcao: "renomear", bloqueia: false };
const SHA = /^[0-9a-f]{40}$/;
const commitDaBranch = async ({ repo, resultado }) => (await runGit(["rev-parse", `refs/heads/soul-agents/${resultado.id}/a`], { cwd: repo.raiz })).trim();
const parteA = (mudancas = {}) => writerPart("a", { revisar: true, ...mudancas });
const roteiroDeA = (correcao) => ({ a: { arquivos: { "a/x.txt": "1" }, ...(correcao && { correcao }) } });

async function rodar(partes, { roteiro, respostas, revisorFalso = createFakeReviewer(respostas), ...opcoes }) {
  const repo = await createRepositoryWithCheck();
  repos.push(repo);
  const falso = createFakeAdapter(roteiro);
  const resultado = await runPlan({
    plano: testPlan(partes),
    raizDoRepo: repo.raiz,
    pastaTemporaria: repo.pastaTemporaria,
    executionsFolder: repo.executionsFolder,
    adaptadores: { gemini: falso.adaptador, implementer: falso.adaptador },
    base: "main",
    lerCota: async () => "normal",
    reviewer: revisorFalso.reviewer,
    ...opcoes,
  });
  const registro = await readRecord(resultado.pastaDaExecucao);
  const parte = registro.partes.find((item) => item.id === "a");
  const arquivosNaIntegracao = (await runGit(["ls-tree", "-r", "--name-only", resultado.branchDaIntegracao], { cwd: repo.raiz })).split("\n");
  const worktree = path.join(path.dirname(repo.raiz), "repo.worktrees", resultado.id, "a");
  return { repo, falso, revisorFalso, resultado, registro, parte, arquivosNaIntegracao, worktree };
}

test("check verde: grava o diff da parte em logs/ e chama o reviewer em modo normal; PASSOU junta como parte comum", async () => {
  const { parte, revisorFalso, arquivosNaIntegracao, worktree, resultado } = await rodar([parteA()], {
    roteiro: roteiroDeA(), respostas: [veredito("PASSOU", [], "carga real")],
  });
  assert.equal(parte.estado, "pronta");
  assert.equal(resultado.codigo, 0);
  assert.ok(arquivosNaIntegracao.includes("a/x.txt"));
  assert.equal(existsSync(worktree), false);
  const { pedido } = revisorFalso.chamadas[0];
  assert.equal(pedido.modo, "normal");
  assert.deepEqual(pedido.achadosAnteriores, []);
  assert.match(pedido.diff, /\+\+\+ b\/a\/x\.txt/);
  assert.doesNotMatch(pedido.diff, /\u001b\[/, "sem cor");
  const logDoDiff = path.join(resultado.pastaDaExecucao, "logs", "a-t1.diff");
  assert.equal(await readFile(logDoDiff, "utf8"), pedido.diff);
  assert.match(parte.resumo, /revisão: PASSOU/);
  assert.match(parte.resumo, /não conferido: carga real/);
});

test("papel com revisão obrigatória vai em modo adversarial", async () => {
  const { revisorFalso, parte } = await rodar([parteA({ papel: "regra" })], { roteiro: roteiroDeA(), respostas: [veredito("PASSOU")] });
  assert.equal(revisorFalso.chamadas[0].pedido.modo, "adversarial");
  assert.equal(parte.estado, "pronta");
});

test("FALHOU: uma correção pelo mesmo adaptador com os achados, check de novo e re-revisão só do diff da correção; PASSOU junta", async () => {
  const { parte, falso, revisorFalso, arquivosNaIntegracao, resultado } = await rodar([parteA()], {
    roteiro: roteiroDeA({ arquivos: { "a/y.txt": "2" } }),
    respostas: [veredito("FALHOU", [achado]), veredito("PASSOU")],
  });
  assert.equal(parte.estado, "pronta");
  assert.deepEqual(falso.estado.correcoes, [[achado]]);
  assert.equal(revisorFalso.chamadas.length, 2);
  const { pedido } = revisorFalso.chamadas[1];
  assert.equal(pedido.modo, "re-revisao");
  assert.deepEqual(pedido.achadosAnteriores, [achado]);
  assert.match(pedido.diff, /a\/y\.txt/);
  assert.doesNotMatch(pedido.diff, /a\/x\.txt/, "só o diff da correção");
  assert.ok(arquivosNaIntegracao.includes("a/x.txt") && arquivosNaIntegracao.includes("a/y.txt"));
  const logs = path.join(resultado.pastaDaExecucao, "logs");
  assert.ok(existsSync(path.join(logs, "a-t1.diff")) && existsSync(path.join(logs, "a-t1.correcao.diff")), "a correção não sobrescreve o diff da primeira rodada");
  assert.match(parte.resumo, /revisão: FALHOU\n- a\/x\.txt:3 não valida a entrada/);
  assert.match(parte.resumo, /re-revisão: PASSOU/);
});

test("correção que não muda nada, ou que a re-revisão não aprova: aguardando-revisao com branch e worktree mantidos", async () => {
  const semMudar = await rodar([parteA()], { roteiro: roteiroDeA({}), respostas: [veredito("FALHOU", [achado])] });
  assert.equal(semMudar.parte.estado, "aguardando-revisao");
  assert.match(semMudar.parte.resumo, /correção: não mudou nada/);
  assert.equal(semMudar.parte.sha, await commitDaBranch(semMudar), "o sha é o commit registrado antes da correção, que é o da branch");
  assert.equal(existsSync(semMudar.worktree), true);
  assert.ok(!semMudar.arquivosNaIntegracao.includes("a/x.txt"));

  for (const segunda of ["FALHOU", "NAO_PROVADO"]) {
    const rodada = await rodar([parteA()], {
      roteiro: roteiroDeA({ arquivos: { "a/y.txt": "2" } }), respostas: [veredito("FALHOU", [achado]), veredito(segunda, [achado], "tudo")],
    });
    const { parte, arquivosNaIntegracao } = rodada;
    assert.equal(parte.estado, "aguardando-revisao");
    assert.match(parte.resumo, new RegExp(`re-revisão: ${segunda}`));
    assert.equal(parte.sha, await commitDaBranch(rodada), "o sha é o commit da correção, o que foi re-revisado");
    assert.ok(!arquivosNaIntegracao.includes("a/x.txt"));
  }
});

test("correção que volta BLOQUEADO, com o check vermelho ou com erro: bloqueada ou falhou, worktree mantido", async () => {
  const bloqueada = await rodar([parteA()], { roteiro: roteiroDeA({ status: "BLOQUEADO" }), respostas: [veredito("FALHOU", [achado])] });
  assert.equal(bloqueada.parte.estado, "bloqueada");
  assert.equal(existsSync(bloqueada.worktree), true);

  const vermelha = await rodar([parteA({ arquivos: ["a/", "FALHA.txt"] })], { roteiro: roteiroDeA({ arquivos: { "FALHA.txt": "x" } }), respostas: [veredito("FALHOU", [achado])], });
  assert.equal(vermelha.parte.estado, "falhou");
  assert.match(vermelha.parte.log, /a-t1\.correcao\.check\.log$/, "o log é o do check da correção, não o da primeira rodada");
  assert.equal(existsSync(vermelha.worktree), true);

  const comErro = await rodar([parteA()], { roteiro: roteiroDeA({ lanca: "agy caiu" }), respostas: [veredito("FALHOU", [achado])] });
  assert.equal(comErro.parte.estado, "falhou");
  assert.match(comErro.parte.resumo, /agy caiu/);
  assert.match(comErro.parte.log, /a-t1\.correcao\.agy\.log$/, "o log é o da correção, não o da primeira rodada");
});

test("NAO_PROVADO, erro do reviewer e resposta inválida: aguardando-revisao com a razão, nada é juntado", async () => {
  const naoProvado = await rodar([parteA()], { roteiro: roteiroDeA(), respostas: [veredito("NAO_PROVADO", [], "não deu para rodar")] });
  assert.equal(naoProvado.parte.estado, "aguardando-revisao");
  assert.match(naoProvado.parte.resumo, /revisão: NAO_PROVADO[\s\S]*não conferido: não deu para rodar/);
  assert.match(naoProvado.parte.sha, SHA);
  assert.ok(!naoProvado.arquivosNaIntegracao.includes("a/x.txt"));
  assert.equal(existsSync(naoProvado.worktree), true);
  const branch = `soul-agents/${naoProvado.resultado.id}/a`;
  const naBranch = await runGit(["show", `refs/heads/${branch}:a/x.txt`], { cwd: naoProvado.repo.raiz });
  assert.equal(naBranch, "1", "a branch exata da parte guarda o trabalho registrado");
  const todas = (await runGit(["for-each-ref", "--format=%(refname:short)", "refs/heads/soul-agents/"], { cwd: naoProvado.repo.raiz })).split("\n");
  assert.ok(todas.includes(branch));

  const comErro = await rodar([parteA()], { roteiro: roteiroDeA(), respostas: [new Error("reviewer fora do ar")] });
  assert.equal(comErro.parte.estado, "aguardando-revisao");
  assert.match(comErro.parte.resumo, /erro do reviewer \(normal\): Error: reviewer fora do ar/);
  assert.match(comErro.parte.sha, SHA);

  const invalida = await rodar([parteA()], { roteiro: roteiroDeA(), respostas: [{ veredito: "TALVEZ" }] });
  assert.equal(invalida.parte.estado, "aguardando-revisao");
  assert.match(invalida.parte.resumo, /resposta inválida do reviewer/);
  assert.match(invalida.parte.sha, SHA);
});

test("parte sem mudança nenhuma: aguardando-revisao e o reviewer nem é chamado", async () => {
  const { parte, revisorFalso } = await rodar([parteA()], { roteiro: {}, respostas: [veredito("PASSOU")] });
  assert.equal(parte.estado, "aguardando-revisao");
  assert.match(parte.resumo, /não mudou nada/);
  assert.match(parte.sha, SHA);
  assert.equal(revisorFalso.chamadas.length, 0);
});

test("check vermelho da primeira rodada: falhou e o reviewer não é chamado", async () => {
  const { parte, revisorFalso } = await rodar([parteA()], { roteiro: { a: { arquivos: { "FALHA.txt": "x" } } }, respostas: [veredito("PASSOU")] });
  assert.equal(parte.estado, "falhou");
  assert.equal(revisorFalso.chamadas.length, 0);
});

test("interrupção durante o reviewer: a parte fica interrompida e nada é juntado", async () => {
  const controle = new AbortController();
  const { parte, resultado, arquivosNaIntegracao } = await rodar([parteA()], {
    roteiro: roteiroDeA(),
    respostas: [async () => { controle.abort(); throw new Error("abortado"); }],
    sinal: controle.signal,
  });
  assert.equal(parte.estado, "falhou");
  assert.match(parte.resumo, /^interrompida/);
  assert.equal(resultado.situacao, "interrompida");
  assert.ok(!arquivosNaIntegracao.includes("a/x.txt"));
});

test("interrupção durante a correção: a parte fica interrompida", async () => {
  const controle = new AbortController();
  const { parte, revisorFalso } = await rodar([parteA()], {
    roteiro: roteiroDeA({ aoRodar: async () => controle.abort() }),
    respostas: [veredito("FALHOU", [achado]), veredito("PASSOU")],
    sinal: controle.signal,
  });
  assert.equal(parte.estado, "falhou");
  assert.match(parte.resumo, /interrompida/);
  assert.equal(revisorFalso.chamadas.length, 1);
});

test("plano com revisar: true e sem reviewer: recusado antes de criar qualquer coisa", async () => {
  const repo = await createRepositoryWithCheck();
  repos.push(repo);
  await assert.rejects(
    runPlan({
      plano: testPlan([parteA()]),
      raizDoRepo: repo.raiz,
      pastaTemporaria: repo.pastaTemporaria,
      executionsFolder: repo.executionsFolder,
      adaptadores: { gemini: createFakeAdapter().adaptador },
      base: "main",
    }),
    (erro) => erro instanceof ExecutionError && /nenhum reviewer/.test(erro.message) && /a/.test(erro.message),
  );
  assert.equal(existsSync(repo.executionsFolder), false);
  assert.equal((await runGit(["branch", "--list", "soul-agents/*"], { cwd: repo.raiz })).trim(), "");
});

const commitarNo = (pasta, mensagem) =>
  runGit(["-c", "user.name=intruso", "-c", "user.email=intruso@example.com", "commit", "--allow-empty", "-m", mensagem], { cwd: pasta });

test("check vermelho depois do registro: falhou, e o commit registrado fica no registro para a retomada", async () => {
  const { parte } = await rodar([parteA({ arquivos: ["FALHA.txt"] })], { roteiro: { a: { arquivos: { "FALHA.txt": "x" } } }, respostas: [veredito("PASSOU")] });
  assert.equal(parte.estado, "falhou");
  assert.match(parte.sha, SHA);
});

test("a branch andou depois do registro (commit durante a revisão): não junta o que não foi revisado; com revisão fica aguardando-revisao", async () => {
  const { parte, arquivosNaIntegracao, worktree, resultado, repo } = await rodar([parteA()], {
    roteiro: roteiroDeA(),
    respostas: [async (_pedido, { pasta }) => { await commitarNo(pasta, "depois do registro"); return veredito("PASSOU"); }],
  });
  assert.equal(parte.estado, "aguardando-revisao");
  assert.match(parte.resumo, /não juntada: a branch soul-agents\/.*está em/);
  assert.match(parte.sha, SHA);
  assert.ok(!arquivosNaIntegracao.includes("a/x.txt"));
  assert.equal(existsSync(worktree), true);
  assert.ok((await runGit(["branch", "--list", `soul-agents/${resultado.id}/a`], { cwd: repo.raiz })).includes(`soul-agents/${resultado.id}/a`));
});

test("a branch andou depois do registro numa parte sem revisão: falhou, worktree mantido", async () => {
  const runCheck = async (dados) => {
    const resultado = await rodarCheckReal(dados);
    await commitarNo(dados.cwd, "commit de processo que sobrou");
    return resultado;
  };
  const { parte, arquivosNaIntegracao, worktree } = await rodar([writerPart("a")], { roteiro: roteiroDeA(), respostas: [], runCheck });
  assert.equal(parte.estado, "falhou");
  assert.match(parte.resumo, /não juntada/);
  assert.ok(!arquivosNaIntegracao.includes("a/x.txt"));
  assert.equal(existsSync(worktree), true);
});

test("antes da correção o worktree volta ao registrado: o lixo que o primeiro check deixou não vira fora do escopo", async () => {
  const { parte, arquivosNaIntegracao, falso } = await rodar([parteA({ arquivos: ["a/", "SUJA.txt"] })], {
    roteiro: roteiroDeA({ arquivos: { "a/y.txt": "2" } }),
    respostas: [veredito("FALHOU", [achado]), veredito("PASSOU")],
  });
  assert.equal(falso.estado.correcoes.length, 1);
  assert.equal(parte.estado, "pronta", parte.resumo);
  assert.ok(!arquivosNaIntegracao.includes("lixo.tmp"));
});

test("parte já registrada (sem commit novo do executor): a revisão roda e o commit registrado é juntado", async () => {
  const registrarAntes = async (pasta) => {
    const base = (await runGit(["rev-parse", "HEAD"], { cwd: pasta })).trim();
    await mkdir(path.join(pasta, "a"), { recursive: true });
    await writeFile(path.join(pasta, "a/x.txt"), "1");
    await recordPartWork({ pasta, base, arquivos: ["a/"], mensagem: "parte a\n\nFaça a." });
  };
  const { parte, revisorFalso, arquivosNaIntegracao } = await rodar([parteA()], {
    roteiro: { a: { aoRodar: registrarAntes } }, respostas: [veredito("PASSOU")],
  });
  assert.equal(revisorFalso.chamadas.length, 1);
  assert.equal(parte.estado, "pronta");
  assert.ok(arquivosNaIntegracao.includes("a/x.txt"));
});

test("só os achados que bloqueiam vão para a correção e para a re-revisão; os outros ficam no resumo como observação", async () => {
  const { parte, falso, revisorFalso } = await rodar([parteA()], {
    roteiro: roteiroDeA({ arquivos: { "a/y.txt": "2" } }),
    respostas: [veredito("FALHOU", [achado, observacao]), veredito("PASSOU", [observacao], "carga")],
  });
  assert.deepEqual(falso.estado.correcoes, [[achado]]);
  assert.deepEqual(revisorFalso.chamadas[1].pedido.achadosAnteriores, [achado]);
  assert.match(parte.resumo, /- observação: a\/x\.txt nome pouco claro/);
  assert.equal(parte.estado, "pronta", "PASSOU com observação e naoConferido passa");
});

test("PASSOU com achado que bloqueia, ou FALHOU sem nenhum: resposta inválida, aguardando-revisao, nada juntado", async () => {
  for (const resposta of [veredito("PASSOU", [achado]), veredito("FALHOU", [observacao])]) {
    const { parte, arquivosNaIntegracao, falso } = await rodar([parteA()], { roteiro: roteiroDeA(), respostas: [resposta] });
    assert.equal(parte.estado, "aguardando-revisao");
    assert.match(parte.resumo, /resposta inválida do reviewer/);
    assert.ok(!arquivosNaIntegracao.includes("a/x.txt"));
    assert.deepEqual(falso.estado.correcoes, []);
  }
});
