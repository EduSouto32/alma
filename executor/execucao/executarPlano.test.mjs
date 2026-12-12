import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { after, before, test } from "node:test";
import { criarWorktree } from "../worktrees/criarWorktree.mjs";
import { executarGit } from "../worktrees/executarGit.mjs";
import { encontroDe } from "./encontroParaTeste.mjs";
import { ErroDeExecucao } from "./erroDeExecucao.mjs";
import { executarPlano } from "./executarPlano.mjs";
import { gravarRegistro } from "./gravarRegistro.mjs";
import { rodarCheck as rodarCheckReal } from "./rodarCheck.mjs";
import { criarAdaptadorFalso, criarRevisorFalso, criarRepositorioComCheck, parteQueEscreve, parteQueLe, planoDeTeste, veredito } from "./execucaoParaTeste.mjs";
import { lerRegistro } from "./lerRegistro.mjs";

const repos = [];
after(() => Promise.all(repos.map((repo) => repo.limpar())));

async function rodar(partes, { roteiro, cota = "normal", aoCriarRepositorio, ...opcoes } = {}) {
  const repo = await criarRepositorioComCheck();
  repos.push(repo);
  aoCriarRepositorio?.(repo);
  const falso = criarAdaptadorFalso(roteiro);
  const mainAntes = (await executarGit(["rev-parse", "main"], { cwd: repo.raiz })).trim();
  const resultado = await executarPlano({
    plano: planoDeTeste(partes),
    raizDoRepo: repo.raiz,
    pastaTemporaria: repo.pastaTemporaria,
    pastaDasExecucoes: repo.pastaDasExecucoes,
    adaptadores: { gemini: falso.adaptador, implementador: falso.adaptador },
    base: "main",
    lerCota: async () => cota,
    revisor: criarRevisorFalso().revisor,
    ...opcoes,
  });
  const registro = await lerRegistro(resultado.pastaDaExecucao);
  const estados = Object.fromEntries(registro.partes.map((parte) => [parte.id, parte.estado]));
  const arquivosNaIntegracao = (await executarGit(["ls-tree", "-r", "--name-only", resultado.branchDaIntegracao], { cwd: repo.raiz })).split("\n");
  const mainDepois = (await executarGit(["rev-parse", "main"], { cwd: repo.raiz })).trim();
  return { repo, falso, resultado, registro, estados, arquivosNaIntegracao, mainIntacta: mainAntes === mainDepois };
}

test("duas ondas: junta as partes na integração, roda o check final e deixa a main intacta", async () => {
  const { resultado, estados, arquivosNaIntegracao, registro, mainIntacta, repo } = await rodar(
    [parteQueEscreve("a"), parteQueEscreve("b", { dependeDe: ["a"] })],
    { roteiro: { a: { arquivos: { "a/x.txt": "1" } }, b: { arquivos: { "b/y.txt": "2" } } } },
  );
  assert.equal(resultado.codigo, 0);
  assert.equal(resultado.situacao, "concluida");
  assert.deepEqual(estados, { a: "pronta", b: "pronta" });
  assert.ok(arquivosNaIntegracao.includes("a/x.txt") && arquivosNaIntegracao.includes("b/y.txt"));
  assert.equal(registro.checkFinal.verde, true);
  assert.equal(registro.integracao.branch, resultado.branchDaIntegracao);
  assert.equal(mainIntacta, true);
  assert.equal(existsSync(path.join(path.dirname(repo.raiz), "repo.worktrees", resultado.id, "a")), false, "worktree de parte pronta é removido");
});

test("respeita o máximo de partes ao mesmo tempo", async () => {
  const partes = Array.from({ length: 6 }, (_, i) => parteQueLe(`p${i}`));
  const encontro = encontroDe(3);
  const roteiro = Object.fromEntries(partes.map((parte) => [parte.id, { aoRodar: encontro }]));
  const { falso, resultado } = await rodar(partes, { roteiro, maximoSimultaneo: 3 });
  assert.equal(resultado.codigo, 0);
  assert.equal(falso.estado.maximoSimultaneo, 3);
});

test("sem limite explícito, roda até 8 ao mesmo tempo", async () => {
  const partes = Array.from({ length: 10 }, (_, i) => parteQueLe(`p${i}`));
  const encontro = encontroDe(8);
  const roteiro = Object.fromEntries(partes.map((parte) => [parte.id, { aoRodar: encontro }]));
  const { falso } = await rodar(partes, { roteiro });
  assert.equal(falso.estado.maximoSimultaneo, 8);
});

test("parte que mexe fora do escopo falha, não entra na integração e mantém o worktree", async () => {
  const { estados, resultado, arquivosNaIntegracao, registro, repo } = await rodar(
    [parteQueEscreve("a")],
    { roteiro: { a: { arquivos: { "a/x.txt": "1", "fora.txt": "2" } } } },
  );
  assert.equal(resultado.codigo, 1);
  assert.equal(estados.a, "falhou");
  assert.match(registro.partes[0].resumo, /fora\.txt/);
  assert.equal(arquivosNaIntegracao.includes("a/x.txt"), false);
  assert.equal(existsSync(path.join(path.dirname(repo.raiz), "repo.worktrees", resultado.id, "a")), true);
});

test("check vermelho no worktree da parte: falha, com o log do check", async () => {
  const { estados, registro, arquivosNaIntegracao } = await rodar(
    [parteQueEscreve("a", { arquivos: ["FALHA.txt"] })],
    { roteiro: { a: { arquivos: { "FALHA.txt": "x" } } } },
  );
  assert.equal(estados.a, "falhou");
  assert.match(registro.partes[0].resumo, /o check terminou com código 1/);
  assert.match(await readFile(registro.partes[0].log, "utf8"), /node verificar\.mjs/);
  assert.equal(arquivosNaIntegracao.includes("FALHA.txt"), false);
});

test("parte com revisar fica aguardando a revisão, com a branch mantida, e a dependente é bloqueada", async () => {
  const { estados, resultado, repo, arquivosNaIntegracao } = await rodar(
    [parteQueEscreve("a", { revisar: true }), parteQueEscreve("b", { dependeDe: ["a"] })],
    { roteiro: { a: { arquivos: { "a/x.txt": "1" } } } },
  );
  assert.deepEqual(estados, { a: "aguardando-revisao", b: "bloqueada" });
  assert.equal(resultado.codigo, 1);
  assert.equal(arquivosNaIntegracao.includes("a/x.txt"), false);
  const branches = await executarGit(["branch", "--list", `alma/${resultado.id}/a`], { cwd: repo.raiz });
  assert.notEqual(branches.trim(), "");
});

test("status BLOQUEADO do agente bloqueia a parte e, em cascata, as que dependem dela", async () => {
  const { estados, registro } = await rodar(
    [parteQueEscreve("a"), parteQueEscreve("b", { dependeDe: ["a"] }), parteQueEscreve("c", { dependeDe: ["b"] })],
    { roteiro: { a: { status: "FALTA_CONTEXTO" } } },
  );
  assert.deepEqual(estados, { a: "bloqueada", b: "bloqueada", c: "bloqueada" });
  assert.match(registro.partes[0].resumo, /FALTA_CONTEXTO/);
  assert.match(registro.partes[1].resumo, /"a" \(bloqueada\)/);
});

test("erro do adaptador falha a parte e a execução segue com as independentes", async () => {
  const { estados, resultado } = await rodar(
    [parteQueEscreve("a"), parteQueEscreve("b")],
    { roteiro: { a: { lanca: "agy quebrou" }, b: { arquivos: { "b/y.txt": "2" } } } },
  );
  assert.deepEqual(estados, { a: "falhou", b: "pronta" });
  assert.equal(resultado.codigo, 1);
});

test("parte que só lê e mexeu em arquivo falha", async () => {
  const { estados } = await rodar([parteQueLe("a")], { roteiro: { a: { semPedido: ["x.js"] } } });
  assert.equal(estados.a, "falhou");
});

/** Um adaptador falso por executor, para saber quem rodou cada parte. */
function umAdaptadorPorExecutor(roteiro) {
  const falsos = Object.fromEntries(["gemini", "opencode", "implementador"].map((executor) => [executor, criarAdaptadorFalso(roteiro)]));
  const porExecutor = (ler) => Object.fromEntries(Object.entries(falsos).map(([executor, falso]) => [executor, ler(falso)]));
  return {
    adaptadores: porExecutor((falso) => falso.adaptador),
    chamadas: () => porExecutor((falso) => [...falso.estado.chamadas].sort()),
  };
}

const quemRodou = (registro) => registro.partes.map((parte) => [parte.id, parte.executor, parte.motivoDaTroca]);
const exploracoes = () => [parteQueLe("a"), parteQueLe("b"), parteQueLe("c")];

test("explorar é dividido entre o gemini e o opencode, sem contar como troca", async () => {
  const { adaptadores, chamadas } = umAdaptadorPorExecutor();
  const avisos = [];
  const { resultado, registro } = await rodar(exploracoes(), { adaptadores, avisar: (linha) => avisos.push(linha) });
  assert.equal(resultado.codigo, 0);
  assert.deepEqual(chamadas(), { gemini: ["a", "c"], opencode: ["b"], implementador: [] });
  assert.deepEqual(quemRodou(registro), [["a", "gemini", null], ["b", "opencode", null], ["c", "gemini", null]]);
  assert.ok(avisos.includes("b: rodando"), avisos.join("\n"));
});

test("Gemini no limite: explorar vai para o opencode, com o registro e o aviso da troca", async () => {
  const { adaptadores, chamadas } = umAdaptadorPorExecutor();
  const avisos = [];
  const { resultado, registro } = await rodar(exploracoes(), { adaptadores, cota: "gemini-no-limite", avisar: (linha) => avisos.push(linha) });
  assert.equal(resultado.codigo, 0);
  assert.deepEqual(chamadas(), { gemini: [], opencode: ["a", "b", "c"], implementador: [] });
  const troca = "Gemini no limite da cota";
  assert.deepEqual(quemRodou(registro), [["a", "opencode", troca], ["b", "opencode", null], ["c", "opencode", troca]]);
  assert.ok(avisos.includes(`a: rodando no opencode (${troca})`), avisos.join("\n"));
  assert.ok(avisos.includes("b: rodando"), "quem já era do opencode não trocou");
});

test("Gemini no limite: a parte que escreve vai para o implementador, e a do Claude da mesma onda roda", async () => {
  const { adaptadores, chamadas } = umAdaptadorPorExecutor({ a: { arquivos: { "a/x.txt": "1" } } });
  const avisos = [];
  const { registro, estados, arquivosNaIntegracao } = await rodar(
    [parteQueEscreve("a"), parteQueEscreve("b", { papel: "regra", revisar: true, arquivos: ["b/"] })],
    { adaptadores, cota: "gemini-no-limite", avisar: (linha) => avisos.push(linha) },
  );
  assert.deepEqual(chamadas(), { gemini: [], opencode: [], implementador: ["a", "b"] });
  assert.deepEqual(estados, { a: "pronta", b: "aguardando-revisao" });
  assert.ok(arquivosNaIntegracao.includes("a/x.txt"));
  assert.deepEqual(quemRodou(registro), [["a", "implementador", "Gemini no limite da cota"], ["b", "implementador", null]]);
  assert.ok(avisos.includes("a: rodando no implementador (Gemini no limite da cota)"), avisos.join("\n"));
});

test("a correção pedida pelo revisor usa o mesmo executor da tentativa", async () => {
  const { adaptadores, chamadas } = umAdaptadorPorExecutor({ a: { arquivos: { "a/x.txt": "1" }, correcao: { arquivos: { "a/y.txt": "2" } } } });
  const achado = { arquivo: "a/x.txt", linha: 1, defeito: "não valida", correcao: "validar", bloqueia: true };
  const { estados } = await rodar([parteQueEscreve("a", { revisar: true })], {
    adaptadores, cota: "gemini-no-limite", revisor: criarRevisorFalso([veredito("FALHOU", [achado]), veredito("PASSOU")]).revisor,
  });
  assert.equal(estados.a, "pronta");
  assert.deepEqual(chamadas(), { gemini: [], opencode: [], implementador: ["a", "a"] });
});

test("Claude no limite: a parte de regra espera com o motivo e o resto roda", async () => {
  const { adaptadores, chamadas } = umAdaptadorPorExecutor();
  const avisos = [];
  const { resultado, registro, estados } = await rodar(
    [parteQueLe("a"), parteQueEscreve("b", { papel: "regra", revisar: true, arquivos: ["b/"] })],
    { adaptadores, cota: "claude-no-limite", avisar: (linha) => avisos.push(linha) },
  );
  assert.equal(resultado.codigo, 3);
  assert.equal(resultado.situacao, "parou-pela-cota");
  assert.deepEqual(estados, { a: "pronta", b: "pendente" });
  assert.deepEqual(chamadas(), { gemini: ["a"], opencode: [], implementador: [] });
  assert.equal(estadoDe(registro, "b").resumo, "Claude no limite da cota, e a parte pede revisão");
  assert.ok(avisos.some((linha) => /b \(Claude no limite da cota, e a parte pede revisão\)/.test(linha)), avisos.join("\n"));
});

test("os dois no limite: nada roda, nem o que seria do opencode, e nada troca", async () => {
  const { adaptadores, chamadas } = umAdaptadorPorExecutor();
  const { resultado, registro } = await rodar([parteQueLe("a"), parteQueLe("b"), parteQueEscreve("c")], { adaptadores, cota: "os-dois-no-limite" });
  assert.equal(resultado.codigo, 3);
  assert.deepEqual(chamadas(), { gemini: [], opencode: [], implementador: [] });
  for (const parte of registro.partes) {
    assert.deepEqual(
      [parte.estado, parte.resumo, parte.executor, parte.motivoDaTroca, parte.tentativas],
      ["pendente", "Claude e Gemini no limite da cota", null, null, 0],
    );
  }
});

test("--seguir-no-limite divide como sempre, sem trocar nem ler a cota", async () => {
  const { adaptadores, chamadas } = umAdaptadorPorExecutor();
  const { resultado, registro } = await rodar([parteQueLe("a"), parteQueLe("b"), parteQueEscreve("c")], {
    adaptadores, seguirNoLimite: true, lerCota: async () => assert.fail("não devia ler a cota"),
  });
  assert.equal(resultado.codigo, 0);
  assert.deepEqual(chamadas(), { gemini: ["a", "c"], opencode: ["b"], implementador: [] });
  assert.deepEqual(quemRodou(registro), [["a", "gemini", null], ["b", "opencode", null], ["c", "gemini", null]]);
});

test("cota só do Claude no limite não segura parte do Gemini sem revisão", async () => {
  const { resultado } = await rodar([parteQueLe("a")], { cota: "claude-no-limite" });
  assert.equal(resultado.codigo, 0);
});

test("cota do Claude no limite segura a parte do Gemini com revisar: true", async () => {
  const { resultado, estados, falso } = await rodar([parteQueEscreve("a", { revisar: true })], { cota: "claude-no-limite" });
  assert.equal(resultado.codigo, 3);
  assert.equal(estados.a, "pendente");
  assert.deepEqual(falso.estado.chamadas, []);
});

test("sem adaptador da reserva, a parte do Gemini espera e a do Claude da mesma onda roda", async () => {
  const { resultado, estados } = await rodar(
    [parteQueLe("a"), parteQueEscreve("b", { papel: "regra", revisar: true, arquivos: ["b/"] })],
    { cota: "gemini-no-limite" },
  );
  assert.equal(estados.a, "pendente");
  assert.equal(estados.b, "aguardando-revisao");
  assert.equal(resultado.codigo, 1, "a parte do Claude espera revisão: incompleta vale mais que parou pela cota");
});

test("quem depende de parte pendente pela cota também fica pendente, e o que não depende segue nas ondas seguintes", async () => {
  const { resultado, estados } = await rodar(
    [parteQueLe("a"), parteQueLe("b", { dependeDe: ["a"] }), parteQueEscreve("c", { papel: "regra", revisar: true, arquivos: ["c/"] }), parteQueLe("d", { dependeDe: ["c"] })],
    { cota: "gemini-no-limite" },
  );
  assert.equal(resultado.codigo, 1);
  assert.equal(estados.a, "pendente");
  assert.equal(estados.b, "pendente");
  assert.equal(estados.c, "aguardando-revisao");
  assert.equal(estados.d, "bloqueada");
});

test("falha numa parte e outra parada pela cota: incompleta, código 1", async () => {
  const { resultado, estados } = await rodar(
    [parteQueLe("a"), parteQueEscreve("b", { papel: "regra", revisar: true, arquivos: ["b/"] })],
    { cota: "claude-no-limite", roteiro: { a: { semPedido: ["x.js"] } } },
  );
  assert.equal(estados.a, "falhou");
  assert.equal(estados.b, "pendente");
  assert.equal(resultado.situacao, "incompleta");
  assert.equal(resultado.codigo, 1);
});

test("dependência de uma que falhou e de uma pendente pela cota: bloqueada, não pendente", async () => {
  const { estados } = await rodar(
    [parteQueLe("a"), parteQueEscreve("b", { papel: "regra", revisar: true, arquivos: ["b/"] }), parteQueLe("c", { dependeDe: ["a", "b"] })],
    { cota: "claude-no-limite", roteiro: { a: { semPedido: ["x.js"] } } },
  );
  assert.equal(estados.c, "bloqueada");
});

test("--seguir-no-limite segue com o Gemini no limite e fica gravado no registro", async () => {
  const { resultado, registro } = await rodar([parteQueLe("a")], { cota: "os-dois-no-limite", seguirNoLimite: true });
  assert.equal(resultado.codigo, 0);
  assert.equal(registro.seguirNoLimite, true);
});

test("a cota é lida antes de cada onda: para na segunda se o Gemini chegou no limite", async () => {
  const decisoes = ["normal", "gemini-no-limite"];
  const { resultado, estados } = await rodar(
    [parteQueLe("a"), parteQueLe("b", { dependeDe: ["a"] })],
    { lerCota: async () => decisoes.shift() },
  );
  assert.equal(resultado.codigo, 3);
  assert.deepEqual(estados, { a: "pronta", b: "pendente" });
});

test("recusa plano com parte de executor sem adaptador, antes de criar qualquer coisa", async () => {
  const repo = await criarRepositorioComCheck();
  repos.push(repo);
  await assert.rejects(
    executarPlano({
      plano: planoDeTeste([{ ...parteQueEscreve("a"), papel: "regra", revisar: true }]),
      raizDoRepo: repo.raiz,
      pastaTemporaria: repo.pastaTemporaria,
      pastaDasExecucoes: repo.pastaDasExecucoes,
      adaptadores: { gemini: async () => assert.fail("não deveria rodar") },
      base: "main",
    }),
    (erro) => erro instanceof ErroDeExecucao && /implementador/.test(erro.message),
  );
  assert.equal(existsSync(repo.pastaDasExecucoes), false);
  assert.equal((await executarGit(["branch", "--list", "alma/*"], { cwd: repo.raiz })).trim(), "");
});

test("recusa plano inválido", async () => {
  const repo = await criarRepositorioComCheck();
  repos.push(repo);
  await assert.rejects(
    executarPlano({
      plano: { formato: 1 }, raizDoRepo: repo.raiz, pastaTemporaria: repo.pastaTemporaria,
      pastaDasExecucoes: repo.pastaDasExecucoes, adaptadores: { gemini: async () => {} },
    }),
    /plano inválido/,
  );
});

const estadoDe = (registro, id) => registro.partes.find((parte) => parte.id === id);

test("o commit da parte tem assunto curto e a tarefa no corpo", async () => {
  const { repo, resultado } = await rodar([parteQueEscreve("a", { tarefa: "Faça a tela.\nCom detalhes." })], { roteiro: { a: { arquivos: { "a/x.txt": "1" } } } });
  const mensagem = await executarGit(["log", "-1", "--format=%B", `${resultado.branchDaIntegracao}^2`], { cwd: repo.raiz });
  assert.equal(mensagem.split("\n")[0], "parte a");
  assert.match(mensagem, /Faça a tela\.\nCom detalhes\./);
});

test("check final vermelho (as partes passam sozinhas, não juntas): incompleta, código 1, worktree do check mantido", async () => {
  const { resultado, registro, estados, repo } = await rodar(
    [parteQueEscreve("a", { arquivos: ["F1.txt"] }), parteQueEscreve("b", { arquivos: ["F2.txt"] })],
    { roteiro: { a: { arquivos: { "F1.txt": "1" } }, b: { arquivos: { "F2.txt": "2" } } } },
  );
  assert.deepEqual(estados, { a: "pronta", b: "pronta" });
  assert.equal(resultado.codigo, 1);
  assert.equal(resultado.situacao, "incompleta");
  assert.equal(registro.checkFinal.verde, false);
  assert.match(registro.checkFinal.motivo, /o check terminou com código 1/);
  assert.ok(resultado.notas.some((nota) => /^check final: worktree do check final mantido em /.test(nota)));
  assert.equal(existsSync(path.join(path.dirname(repo.raiz), "repo.worktrees", resultado.id, "check-final")), true);
});

test("check que deixa arquivo novo no worktree: o worktree fica e a lista do que sobrou vai ao resumo, às notas e ao registro", async () => {
  const { resultado, registro, estados } = await rodar(
    [parteQueEscreve("a", { arquivos: ["SUJA.txt"] })],
    { roteiro: { a: { arquivos: { "SUJA.txt": "x" } } } },
  );
  assert.equal(estados.a, "pronta");
  assert.equal(resultado.codigo, 0);
  assert.match(estadoDe(registro, "a").resumo, /worktree mantido para inspeção[\s\S]*lixo\.tmp/);
  assert.ok(resultado.notas.some((nota) => nota.startsWith("a: ") && nota.includes("lixo.tmp")));
  assert.ok(resultado.notas.some((nota) => nota.startsWith("check final: ") && nota.includes("lixo.tmp")));
  assert.deepEqual(registro.notas, resultado.notas);
});

test("conflito de junção: a parte falha com o conflito, a branch e o worktree ficam, e a outra segue", async () => {
  let repoDoTeste;
  const conflitar = async () => {
    const raiz = repoDoTeste.raiz;
    const git = (...argumentos) => executarGit(argumentos, { cwd: raiz });
    const branch = (await git("branch", "--list", "alma/*/_integracao", "--format=%(refname:short)")).trim();
    const pasta = path.join(path.dirname(raiz), "conflito");
    await git("worktree", "add", pasta, branch);
    const naPasta = (...argumentos) => executarGit(["-c", "user.name=t", "-c", "user.email=t@t", ...argumentos], { cwd: pasta });
    await mkdir(path.join(pasta, "b"), { recursive: true });
    await writeFile(path.join(pasta, "b", "y.txt"), "de fora\n");
    await naPasta("add", ".");
    await naPasta("commit", "-m", "mudança de fora");
    await git("worktree", "remove", pasta);
  };
  const { estados, registro, resultado } = await rodar(
    [parteQueEscreve("a"), parteQueEscreve("b")],
    {
      roteiro: { a: { arquivos: { "a/x.txt": "1" } }, b: { arquivos: { "b/y.txt": "meu\n" }, aoRodar: conflitar } },
      aoCriarRepositorio: (repo) => { repoDoTeste = repo; },
    },
  );
  assert.deepEqual(estados, { a: "pronta", b: "falhou" });
  assert.match(estadoDe(registro, "b").resumo, /ErroDeConflitoNaJuncao: .*conflita com .*b\/y\.txt/);
  assert.equal(resultado.codigo, 1);
});

test("falha de gravação do desfecho: a parte vira falhou, as em andamento terminam, nenhuma nova começa e o registro fecha com código 1", async () => {
  const gravar = async (pasta, registro) => {
    if (registro.partes.find((parte) => parte.id === "a").estado === "pronta") throw new Error("disco cheio");
    return gravarRegistro(pasta, registro);
  };
  const { resultado, registro, estados, falso } = await rodar(
    [parteQueLe("a"), parteQueLe("b", { }), parteQueLe("c", { dependeDe: ["a"] })],
    { roteiro: { b: { espera: 400 } }, gravar },
  );
  assert.equal(resultado.codigo, 1);
  assert.equal(resultado.situacao, "incompleta");
  assert.match(resultado.motivo, /erro de infraestrutura:.*disco cheio/);
  assert.deepEqual(estados, { a: "falhou", b: "pronta", c: "pendente" });
  assert.match(estadoDe(registro, "a").resumo, /erro de infraestrutura/);
  assert.equal(registro.situacao, "incompleta");
  assert.ok(registro.fim);
  assert.ok(!falso.estado.chamadas.includes("c"));
  assert.equal(registro.checkFinal, null);
});

test("falha de gravação passageira é tentada de novo e a parte termina pronta", async () => {
  let falhas = 2;
  const gravar = async (pasta, registro) => {
    if (registro.partes[0].estado === "pronta" && falhas-- > 0) throw new Error("travado");
    return gravarRegistro(pasta, registro);
  };
  const { resultado, estados } = await rodar([parteQueLe("a")], { gravar });
  assert.equal(estados.a, "pronta");
  assert.equal(resultado.codigo, 0);
});

test("a leitura da cota que lança na segunda onda fecha o registro como incompleta, sem iniciar partes novas", async () => {
  const decisoes = ["normal"];
  const lerCota = async () => { if (decisoes.length === 0) throw new Error("cota fora do ar"); return decisoes.shift(); };
  const { resultado, estados, registro, falso } = await rodar(
    [parteQueLe("a"), parteQueLe("b", { dependeDe: ["a"] })],
    { lerCota },
  );
  assert.equal(resultado.codigo, 1);
  assert.equal(resultado.situacao, "incompleta");
  assert.match(registro.motivo, /cota fora do ar/);
  assert.deepEqual(estados, { a: "pronta", b: "pendente" });
  assert.deepEqual(falso.estado.chamadas, ["a"]);
});

test("base que não existe é recusada antes de criar qualquer coisa", async () => {
  const repo = await criarRepositorioComCheck();
  repos.push(repo);
  await assert.rejects(
    executarPlano({
      plano: planoDeTeste([parteQueLe("a")]), raizDoRepo: repo.raiz, pastaTemporaria: repo.pastaTemporaria,
      pastaDasExecucoes: repo.pastaDasExecucoes, adaptadores: { gemini: async () => {} }, base: "nao-existe",
    }),
    (erro) => erro instanceof ErroDeExecucao && /base inválida/.test(erro.message),
  );
  assert.equal(existsSync(repo.pastaDasExecucoes), false);
});

test("sinal abortado: mata o adaptador e o check em andamento, grava as partes como interrompidas e a execução como interrompida", async () => {
  const controle = new AbortController();
  const rodarCheck = (dados) => {
    setTimeout(() => controle.abort(), 500);
    return rodarCheckReal(dados);
  };
  const inicio = Date.now();
  const { resultado, registro, estados, falso } = await rodar(
    [
      parteQueEscreve("a", { arquivos: ["LENTA.txt"] }),
      parteQueLe("b"),
      parteQueLe("c", { dependeDe: ["a"] }),
    ],
    { roteiro: { a: { arquivos: { "LENTA.txt": "x" } }, b: { espera: 20_000 } }, sinal: controle.signal, rodarCheck },
  );
  assert.ok(Date.now() - inicio < 25_000, "não esperou os 30 s do check nem os 20 s do adaptador");
  assert.equal(resultado.codigo, 1);
  assert.equal(resultado.situacao, "interrompida");
  assert.equal(registro.motivo, "interrompida por sinal");
  assert.deepEqual(estados, { a: "falhou", b: "falhou", c: "pendente" });
  assert.equal(estadoDe(registro, "a").resumo, "interrompida");
  assert.match(estadoDe(registro, "b").resumo, /^interrompida \(Error: /);
  assert.equal(registro.checkFinal, null);
  assert.ok(!falso.estado.chamadas.includes("c"));
});

test("sinal já abortado ao começar: nenhuma parte roda e a execução fica interrompida", async () => {
  const { resultado, estados, falso } = await rodar([parteQueLe("a")], { sinal: AbortSignal.abort() });
  assert.equal(resultado.situacao, "interrompida");
  assert.equal(estados.a, "pendente");
  assert.deepEqual(falso.estado.chamadas, []);
});

test("interrompida antes de uma parte da onda começar: o worktree dela sai e a parte continua pendente", async () => {
  const controle = new AbortController();
  const { repo, resultado, estados } = await rodar([parteQueLe("a"), parteQueLe("b")], {
    roteiro: { a: { aoRodar: async () => controle.abort() } }, maximoSimultaneo: 1, sinal: controle.signal,
  });
  const worktrees = path.join(path.dirname(repo.raiz), "repo.worktrees", resultado.id);
  assert.deepEqual(estados, { a: "falhou", b: "pendente" });
  assert.equal(existsSync(path.join(worktrees, "a")), true, "o de quem estava rodando fica para inspeção");
  assert.equal(existsSync(path.join(worktrees, "b")), false);
});

test("falha de gravação no meio da onda: o worktree de quem não começou sai", async () => {
  const gravar = async (pasta, registro) => {
    if (registro.partes[0].estado === "pronta") throw new Error("disco cheio");
    return gravarRegistro(pasta, registro);
  };
  const { repo, resultado, estados } = await rodar([parteQueLe("a"), parteQueLe("b")], { gravar, maximoSimultaneo: 1 });
  assert.equal(estados.b, "pendente");
  assert.equal(existsSync(path.join(path.dirname(repo.raiz), "repo.worktrees", resultado.id, "b")), false);
});

test("a parte parada pela cota grava o motivo no resumo e continua pendente, sem tentativa", async () => {
  const { registro } = await rodar(
    [parteQueLe("a"), parteQueLe("b", { dependeDe: ["a"] }), parteQueLe("c", { dependeDe: ["b"] })],
    { cota: "gemini-no-limite" },
  );
  const [a, b, c] = ["a", "b", "c"].map((id) => registro.partes.find((parte) => parte.id === id));
  assert.deepEqual([a.estado, b.estado, c.estado], ["pendente", "pendente", "pendente"]);
  assert.equal(a.resumo, "Gemini no limite da cota, e a reserva opencode está indisponível");
  assert.match(b.resumo, /espera "a", pendente pela cota/);
  assert.match(c.resumo, /espera "b", pendente pela cota/);
  assert.deepEqual([a.tentativas, b.tentativas, c.tentativas], [0, 0, 0]);
});

test("a cota que não pôde ser lida na primeira onda: incompleta, nenhum adaptador chamado e registro fechado", async () => {
  const { resultado, falso, registro, estados } = await rodar([parteQueLe("a")], {
    lerCota: async () => { throw new Error("cota fora do ar"); },
  });
  assert.equal(resultado.codigo, 1);
  assert.deepEqual(falso.estado.chamadas, []);
  assert.equal(registro.situacao, "incompleta");
  assert.match(registro.motivo, /cota fora do ar/);
  assert.ok(registro.fim);
  assert.equal(estados.a, "pendente");
});

test("com --seguir-no-limite a cota nem é lida", async () => {
  let leituras = 0;
  await rodar([parteQueLe("a")], { seguirNoLimite: true, lerCota: async () => { leituras++; return "os-dois-no-limite"; } });
  assert.equal(leituras, 0);
});

test("onda inteira bloqueada pela falha de uma dependência: a cota não é lida de novo", async () => {
  let leituras = 0;
  const { estados } = await rodar([parteQueLe("a"), parteQueLe("b", { dependeDe: ["a"] })], {
    roteiro: { a: { semPedido: ["x.js"] } }, lerCota: async () => { leituras++; return "normal"; },
  });
  assert.deepEqual(estados, { a: "falhou", b: "bloqueada" });
  assert.equal(leituras, 1);
});

test("onda inteira adiada por dependência pendente: a cota não é lida de novo", async () => {
  let leituras = 0;
  const { estados } = await rodar([parteQueLe("a"), parteQueLe("b", { dependeDe: ["a"] })], {
    lerCota: async () => { leituras++; return "gemini-no-limite"; },
  });
  assert.deepEqual(estados, { a: "pendente", b: "pendente" });
  assert.equal(leituras, 1);
});

test("plano de duas ondas lê a cota exatamente uma vez por onda", async () => {
  const eventos = [];
  const aoRodar = (id) => () => { eventos.push(id); };
  const { resultado, estados } = await rodar(
    [parteQueLe("a"), parteQueLe("b"), parteQueLe("c", { dependeDe: ["a"] }), parteQueLe("d", { dependeDe: ["b"] })],
    {
      roteiro: { a: { aoRodar: aoRodar("a") }, b: { aoRodar: aoRodar("b") }, c: { aoRodar: aoRodar("c") }, d: { aoRodar: aoRodar("d") } },
      lerCota: async () => { eventos.push("cota"); return "normal"; },
    },
  );
  assert.equal(resultado.codigo, 0);
  assert.deepEqual(estados, { a: "pronta", b: "pronta", c: "pronta", d: "pronta" });
  assert.equal(eventos.filter((evento) => evento === "cota").length, 2);
  assert.equal(eventos[0], "cota");
  assert.deepEqual(eventos.slice(1, 3).sort(), ["a", "b"]);
  assert.equal(eventos[3], "cota");
  assert.deepEqual(eventos.slice(4).sort(), ["c", "d"]);
});

test("interrupção depois de uma parte adiada pela cota: interrompida, não parou-pela-cota", async () => {
  const controle = new AbortController();
  const { resultado, estados } = await rodar(
    [parteQueLe("a"), parteQueEscreve("c", { papel: "regra", revisar: true, arquivos: ["c/"] }), parteQueLe("d", { dependeDe: ["c"] })],
    { cota: "gemini-no-limite", sinal: controle.signal, roteiro: { c: { aoRodar: async () => controle.abort() } } },
  );
  assert.equal(estados.a, "pendente");
  assert.equal(estados.d, "pendente");
  assert.equal(resultado.situacao, "interrompida");
  assert.equal(resultado.codigo, 1);
});

test("grava o plano em plano.json antes do primeiro registro, e o registro leva worktree e sha de cada parte", async () => {
  const partes = [parteQueEscreve("a")];
  const { resultado, registro } = await rodar(partes, { roteiro: { a: { arquivos: { "a/x.txt": "1" } } } });
  assert.deepEqual(JSON.parse(await readFile(path.join(resultado.pastaDaExecucao, "plano.json"), "utf8")), planoDeTeste(partes));
  const parte = registro.partes[0];
  assert.equal(parte.worktree.tentativa, 1);
  assert.equal(parte.worktree.branch, `alma/${resultado.id}/a`);
  assert.match(parte.sha, /^[0-9a-f]{40}$/);
});

test("worktree deixado por um processo morto (sem registro) não é reaproveitado: a parte usa a tentativa seguinte", async () => {
  const repo = await criarRepositorioComCheck();
  repos.push(repo);
  const id = "20260105-030409-a1b2";
  const sobra = await criarWorktree({ raizDoRepo: repo.raiz, pastaTemporaria: repo.pastaTemporaria, execucao: id, parte: "a", base: "main" });
  const falso = criarAdaptadorFalso({ a: { arquivos: { "a/x.txt": "1" } } });
  const resultado = await executarPlano({
    plano: planoDeTeste([parteQueEscreve("a")]), raizDoRepo: repo.raiz, pastaTemporaria: repo.pastaTemporaria,
    pastaDasExecucoes: repo.pastaDasExecucoes, adaptadores: { gemini: falso.adaptador, implementador: falso.adaptador },
    base: "main", lerCota: async () => "normal", gerarId: () => id, revisor: criarRevisorFalso().revisor,
  });
  const registro = await lerRegistro(resultado.pastaDaExecucao);
  assert.equal(resultado.codigo, 0);
  assert.equal(registro.partes[0].worktree.tentativa, 2);
  assert.equal(registro.partes[0].worktree.branch, `alma/${id}/a.2`);
  assert.equal(existsSync(sobra.pasta), true, "o worktree da sobra continua onde estava");
  assert.equal(existsSync(`${sobra.pasta}.2`), false, "o da tentativa 2 saiu depois da junção");
});

test("sobra do check final de um processo morto não é reaproveitada: o check roda na tentativa seguinte e só ela é removida", async () => {
  const repo = await criarRepositorioComCheck();
  repos.push(repo);
  const id = "20260105-030409-c3d4";
  const sobra = await criarWorktree({ raizDoRepo: repo.raiz, pastaTemporaria: repo.pastaTemporaria, execucao: id, parte: "check-final", base: "main" });
  const falso = criarAdaptadorFalso({ a: { arquivos: { "a/x.txt": "1" } } });
  const resultado = await executarPlano({
    plano: planoDeTeste([parteQueEscreve("a")]), raizDoRepo: repo.raiz, pastaTemporaria: repo.pastaTemporaria,
    pastaDasExecucoes: repo.pastaDasExecucoes, adaptadores: { gemini: falso.adaptador, implementador: falso.adaptador },
    base: "main", lerCota: async () => "normal", gerarId: () => id, revisor: criarRevisorFalso().revisor,
  });
  assert.equal(resultado.codigo, 0);
  assert.equal(existsSync(sobra.pasta), true);
  assert.equal(existsSync(`${sobra.pasta}.2`), false);
});
