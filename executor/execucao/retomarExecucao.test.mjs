import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { after, test } from "node:test";
import { executarGit } from "../worktrees/executarGit.mjs";
import { ErroDeExecucao } from "./erroDeExecucao.mjs";
import { executarPlano } from "./executarPlano.mjs";
import { gravarRegistro } from "./gravarRegistro.mjs";
import { lerRegistro } from "./lerRegistro.mjs";
import { retomarExecucao } from "./retomarExecucao.mjs";
import { ARQUIVO_DA_TRAVA } from "./travarExecucao.mjs";
import {
  criarAdaptadorFalso, criarRepositorioComCheck, criarRevisorFalso, parteQueEscreve, parteQueLe, planoDeTeste, veredito,
} from "./execucaoParaTeste.mjs";

const repos = [];
after(() => Promise.all(repos.map((repo) => repo.limpar())));

/** Roda o plano uma vez (a execução que "parou") e devolve o repositório e o id para retomar. */
async function primeiraExecucao(partes, { roteiro, cota = "normal", revisor = criarRevisorFalso().revisor } = {}) {
  const repo = await criarRepositorioComCheck();
  repos.push(repo);
  const falso = criarAdaptadorFalso(roteiro);
  const resultado = await executarPlano({
    plano: planoDeTeste(partes), raizDoRepo: repo.raiz, pastaTemporaria: repo.pastaTemporaria, pastaDasExecucoes: repo.pastaDasExecucoes,
    adaptadores: { gemini: falso.adaptador, implementador: falso.adaptador }, base: "main", lerCota: async () => cota, revisor,
  });
  return { repo, id: resultado.id, resultado, pasta: resultado.pastaDaExecucao };
}

async function retomar({ repo, id }, { roteiro, cota = "normal", revisor = criarRevisorFalso().revisor, ...opcoes } = {}) {
  const falso = criarAdaptadorFalso(roteiro);
  const resultado = await retomarExecucao({
    id, raizDoRepo: repo.raiz, pastaTemporaria: repo.pastaTemporaria, pastaDasExecucoes: repo.pastaDasExecucoes,
    montar: async () => ({ adaptadores: { gemini: falso.adaptador, implementador: falso.adaptador }, revisor }),
    lerCota: async () => cota, ...opcoes,
  });
  const registro = await lerRegistro(resultado.pastaDaExecucao);
  return { resultado, registro, falso, estados: Object.fromEntries(registro.partes.map((parte) => [parte.id, parte.estado])) };
}

/** Simula o processo que morreu: o registro volta a ter partes "rodando" e nenhuma situação final. */
async function comoProcessoMorto({ pasta }, mudar) {
  const registro = await lerRegistro(pasta);
  for (const parte of registro.partes) mudar(parte);
  delete registro.situacao; delete registro.motivo; delete registro.fim; delete registro.checkFinal;
  await gravarRegistro(pasta, registro);
}

const recusa = (promessa, texto) => assert.rejects(promessa, (erro) => erro instanceof ErroDeExecucao && texto.test(erro.message));

test("parte que falhou volta a rodar, as prontas não rodam de novo, e a retomada fica no registro", async () => {
  const partes = [parteQueEscreve("a"), parteQueEscreve("b")];
  const execucao = await primeiraExecucao(partes, { roteiro: { a: { arquivos: { "a/x.txt": "1" } }, b: { lanca: "caiu" } } });
  assert.equal(execucao.resultado.codigo, 1);
  const { resultado, registro, falso, estados } = await retomar(execucao, { roteiro: { b: { arquivos: { "b/y.txt": "2" } } }, seguirNoLimite: true });
  assert.equal(resultado.codigo, 0);
  assert.equal(resultado.situacao, "concluida");
  assert.deepEqual(estados, { a: "pronta", b: "pronta" });
  assert.deepEqual(falso.estado.chamadas, ["b"]);
  assert.equal(registro.checkFinal.verde, true);
  assert.equal(registro.retomadas.length, 1);
  const [retomada] = registro.retomadas;
  assert.deepEqual({ ...retomada, inicio: typeof retomada.inicio }, {
    inicio: "string", seguirNoLimite: true, refazer: [], situacaoAnterior: "incompleta", motivoAnterior: null,
  });
  const arquivos = (await executarGit(["ls-tree", "-r", "--name-only", resultado.branchDaIntegracao], { cwd: execucao.repo.raiz })).split("\n");
  assert.ok(arquivos.includes("a/x.txt") && arquivos.includes("b/y.txt"));
});

test("parte bloqueada pela falha de outra volta a rodar junto com ela", async () => {
  const execucao = await primeiraExecucao([parteQueEscreve("a"), parteQueEscreve("b", { dependeDe: ["a"] })], { roteiro: { a: { lanca: "caiu" } } });
  const { resultado, falso, estados } = await retomar(execucao);
  assert.equal(resultado.codigo, 0);
  assert.deepEqual(estados, { a: "pronta", b: "pronta" });
  assert.deepEqual(falso.estado.chamadas, ["a", "b"]);
});

test("aguardando-revisao fica como está sem --refazer: nada roda e a execução segue incompleta", async () => {
  const execucao = await primeiraExecucao([parteQueEscreve("a", { revisar: true })], { roteiro: { a: { arquivos: { "a/x.txt": "1" } } } });
  const { resultado, falso, estados } = await retomar(execucao);
  assert.equal(estados.a, "aguardando-revisao");
  assert.equal(resultado.codigo, 1);
  assert.deepEqual(falso.estado.chamadas, []);
});

test("--refazer põe a parte aguardando-revisao de volta para rodar numa tentativa nova", async () => {
  const execucao = await primeiraExecucao([parteQueEscreve("a", { revisar: true })], { roteiro: { a: { arquivos: { "a/x.txt": "1" } } } });
  const { resultado, registro, falso, estados } = await retomar(execucao, {
    refazer: ["a", "a"], roteiro: { a: { arquivos: { "a/x.txt": "2" } } }, revisor: criarRevisorFalso([veredito("PASSOU")]).revisor,
  });
  assert.deepEqual(falso.estado.chamadas, ["a"]);
  assert.equal(estados.a, "pronta");
  assert.equal(resultado.codigo, 0);
  assert.equal(registro.partes[0].tentativas, 2);
  assert.deepEqual(registro.retomadas[0].refazer, ["a"]);
});

test("--refazer só vale para parte aguardando-revisao, e a parte tem de estar no plano; o registro não muda", async () => {
  const execucao = await primeiraExecucao([parteQueEscreve("a"), parteQueEscreve("b")], { roteiro: { b: { lanca: "caiu" } } });
  const antes = await lerRegistro(execucao.pasta);
  await recusa(retomar(execucao, { refazer: ["b"] }), /--refazer só vale para parte aguardando-revisao: b \(falhou\)/);
  await recusa(retomar(execucao, { refazer: ["a"] }), /a \(pronta\)/);
  await recusa(retomar(execucao, { refazer: ["z"] }), /não está no plano: z/);
  assert.deepEqual(await lerRegistro(execucao.pasta), antes);
});

test("execução concluída não tem o que retomar", async () => {
  const execucao = await primeiraExecucao([parteQueEscreve("a")]);
  assert.equal(execucao.resultado.situacao, "concluida");
  await recusa(retomar(execucao), /já está concluída/);
});

test("execução sem plano.json é recusada com a razão", async () => {
  const execucao = await primeiraExecucao([parteQueEscreve("a"), parteQueEscreve("b")], { roteiro: { b: { lanca: "caiu" } } });
  await rm(path.join(execucao.pasta, "plano.json"));
  await recusa(retomar(execucao), /não tem plano\.json/);
});

test("plano guardado com ids ou papéis diferentes do registro é recusado", async () => {
  const execucao = await primeiraExecucao([parteQueEscreve("a"), parteQueEscreve("b")], { roteiro: { b: { lanca: "caiu" } } });
  const planoOriginal = planoDeTeste([parteQueEscreve("a"), parteQueEscreve("b")]);
  await writeFile(path.join(execucao.pasta, "plano.json"), JSON.stringify(planoDeTeste([parteQueEscreve("a"), parteQueEscreve("c")])));
  await recusa(retomar(execucao), /b só está no registro; c só está no plano|c só está no plano; b só está no registro/);
  await writeFile(path.join(execucao.pasta, "plano.json"), JSON.stringify({ ...planoOriginal, partes: [parteQueEscreve("a"), parteQueLe("b")] }));
  await recusa(retomar(execucao), /b tem o papel explorar no plano e mecanico no registro/);
});

test("execução que não existe é recusada", async () => {
  const repo = await criarRepositorioComCheck();
  repos.push(repo);
  await recusa(retomar({ repo, id: "20260105-030409-a1b2" }), /não existe/);
});

test("processo morto depois da junção e antes de gravar: a parte vira pronta e não roda de novo, com o check final", async () => {
  const execucao = await primeiraExecucao([parteQueEscreve("a", { arquivos: ["a/"] })], { roteiro: { a: { arquivos: { "a/x.txt": "1" } } } });
  await comoProcessoMorto(execucao, (parte) => { parte.estado = "rodando"; });
  const { resultado, registro, falso, estados } = await retomar(execucao);
  assert.deepEqual(falso.estado.chamadas, []);
  assert.equal(estados.a, "pronta");
  assert.equal(registro.partes[0].resumo, "junção encontrada na integração; o registro não chegou a gravá-la");
  assert.equal(resultado.codigo, 0);
  assert.equal(registro.checkFinal.verde, true);
  assert.equal(registro.retomadas[0].situacaoAnterior, null);
});

test("a junção feita vale mesmo com a parte marcada como falhou e com sha de check que não passou", async () => {
  const execucao = await primeiraExecucao([parteQueEscreve("a")], { roteiro: { a: { arquivos: { "a/x.txt": "1" } } } });
  await comoProcessoMorto(execucao, (parte) => { parte.estado = "falhou"; });
  const { estados, falso } = await retomar(execucao);
  assert.equal(estados.a, "pronta");
  assert.deepEqual(falso.estado.chamadas, []);
});

test("processo morto durante a parte, sem junção: ela vira falhou, volta a pendente e roda numa tentativa nova", async () => {
  const execucao = await primeiraExecucao([parteQueEscreve("a"), parteQueEscreve("b")], { roteiro: { a: { arquivos: { "a/x.txt": "1" } }, b: { lanca: "caiu" } } });
  await comoProcessoMorto(execucao, (parte) => { if (parte.id === "b") parte.estado = "rodando"; });
  const { resultado, registro, falso, estados } = await retomar(execucao, { roteiro: { b: { arquivos: { "b/y.txt": "2" } } } });
  assert.deepEqual(falso.estado.chamadas, ["b"]);
  assert.deepEqual(estados, { a: "pronta", b: "pronta" });
  assert.equal(resultado.codigo, 0);
  assert.equal(registro.partes[1].historico.at(-1).resumo, "o processo morreu antes de gravar o desfecho da parte");
});

test("junção de outro autor com a mesma mensagem não prova nada", async () => {
  const execucao = await primeiraExecucao([parteQueEscreve("a"), parteQueEscreve("b")], { roteiro: { a: { arquivos: { "a/x.txt": "1" } }, b: { lanca: "caiu" } } });
  const { raiz } = execucao.repo;
  const branch = `alma/${execucao.id}/_integracao`;
  const git = (...argumentos) => executarGit(argumentos, { cwd: raiz });
  await git("checkout", "-q", "--detach", branch);
  await git("commit", "--allow-empty", "-q", "-m", "junta a parte b");
  const sha = (await git("rev-parse", "HEAD")).trim();
  await git("checkout", "-q", "main");
  await git("update-ref", `refs/heads/${branch}`, sha);
  const { falso, estados } = await retomar(execucao, { roteiro: { b: { arquivos: { "b/y.txt": "2" } } } });
  assert.equal(estados.b, "pronta");
  assert.deepEqual(falso.estado.chamadas, ["b"], "b rodou: o commit sem os dois pais e de outro autor não conta como junção");
});

/** A retomada com um adaptador falso por executor, para saber quem rodou a parte. */
async function retomarPorExecutor(execucao, { roteiro, ...opcoes } = {}) {
  const falsos = Object.fromEntries(["gemini", "opencode", "implementador"].map((executor) => [executor, criarAdaptadorFalso(roteiro)]));
  const porExecutor = (ler) => Object.fromEntries(Object.entries(falsos).map(([executor, falso]) => [executor, ler(falso)]));
  const retomada = await retomar(execucao, {
    montar: async () => ({ adaptadores: porExecutor((falso) => falso.adaptador), revisor: criarRevisorFalso().revisor }),
    ...opcoes,
  });
  return { ...retomada, chamadas: porExecutor((falso) => [...falso.estado.chamadas].sort()) };
}

const quemRodou = (parte) => [parte.executor, parte.motivoDaTroca];
const TROCA = "Gemini no limite da cota";

/** A parte que foi para o implementador pela troca e falhou. */
const falhouNaReserva = () => primeiraExecucao([parteQueEscreve("a")], { cota: "gemini-no-limite", roteiro: { a: { lanca: "caiu" } } });

test("a retomada mantém o executor gravado, mesmo com o gemini de volta", async () => {
  const execucao = await falhouNaReserva();
  const { chamadas, registro, estados } = await retomarPorExecutor(execucao, { roteiro: { a: { arquivos: { "a/x.txt": "1" } } } });
  assert.deepEqual(chamadas, { gemini: [], opencode: [], implementador: ["a"] });
  assert.equal(estados.a, "pronta");
  assert.deepEqual(quemRodou(registro.partes[0]), ["implementador", TROCA]);
  assert.deepEqual(quemRodou(registro.partes[0].historico[0]), ["implementador", TROCA]);
});

test("o executor gravado sobrevive a uma retomada em que a parte só esperou", async () => {
  const execucao = await falhouNaReserva();
  const esperou = await retomarPorExecutor(execucao, { cota: "os-dois-no-limite" });
  assert.equal(esperou.estados.a, "pendente");
  const { chamadas, registro } = await retomarPorExecutor(execucao);
  assert.deepEqual(chamadas, { gemini: [], opencode: [], implementador: ["a"] });
  assert.deepEqual(quemRodou(registro.partes[0]), ["implementador", TROCA]);
});

test("retomada em que o executor gravado está no limite: a parte é escolhida de novo", async () => {
  const execucao = await falhouNaReserva();
  const { chamadas, registro } = await retomarPorExecutor(execucao, { cota: "claude-no-limite" });
  assert.deepEqual(chamadas, { gemini: ["a"], opencode: [], implementador: [] });
  assert.deepEqual(quemRodou(registro.partes[0]), ["gemini", null]);
  assert.deepEqual(quemRodou(registro.partes[0].historico[0]), ["implementador", TROCA]);
});

test("explorar mantém o opencode gravado, mesmo que a divisão daria o gemini", async () => {
  const execucao = await primeiraExecucao([parteQueLe("a"), parteQueEscreve("b")], { roteiro: { b: { lanca: "caiu" } } });
  await comoProcessoMorto(execucao, (parte) => {
    if (parte.id === "a") Object.assign(parte, { estado: "rodando", executor: "opencode", motivoDaTroca: TROCA });
  });
  const { chamadas, registro } = await retomarPorExecutor(execucao);
  assert.deepEqual(chamadas, { gemini: ["b"], opencode: ["a"], implementador: [] });
  assert.deepEqual(quemRodou(registro.partes[0]), ["opencode", TROCA]);
});

test("parte que nunca rodou é escolhida do zero na retomada", async () => {
  const execucao = await primeiraExecucao([parteQueEscreve("a")], { cota: "os-dois-no-limite" });
  const { chamadas, registro } = await retomarPorExecutor(execucao, { roteiro: { a: { arquivos: { "a/x.txt": "1" } } } });
  assert.deepEqual(chamadas, { gemini: ["a"], opencode: [], implementador: [] });
  assert.deepEqual(quemRodou(registro.partes[0]), ["gemini", null]);
});

test("registro antigo, sem executor nem motivoDaTroca nas partes e no histórico: escolhe o executor do zero e termina", async () => {
  const execucao = await falhouNaReserva();
  await retomar(execucao, { roteiro: { a: { lanca: "caiu de novo" } } });
  const antigo = await lerRegistro(execucao.pasta);
  assert.equal(antigo.partes[0].historico.length, 1);
  for (const parte of antigo.partes) {
    delete parte.executor;
    delete parte.motivoDaTroca;
    for (const tentativa of parte.historico) {
      delete tentativa.executor;
      delete tentativa.motivoDaTroca;
    }
  }
  await gravarRegistro(execucao.pasta, antigo);
  const { resultado, chamadas, registro, estados } = await retomarPorExecutor(execucao, {
    roteiro: { a: { arquivos: { "a/x.txt": "1" } } },
  });
  assert.equal(resultado.codigo, 0);
  assert.equal(resultado.situacao, "concluida");
  assert.deepEqual(estados, { a: "pronta" });
  assert.deepEqual(chamadas, { gemini: ["a"], opencode: [], implementador: [] });
  assert.deepEqual(quemRodou(registro.partes[0]), ["gemini", null]);
  assert.deepEqual(quemRodou(registro.partes[0].historico[1]), [null, null]);
});

test("retomada com o Gemini no limite: explorar dividido e a parte que escreve vão para as reservas", async () => {
  const partes = [parteQueLe("a"), parteQueEscreve("b")];
  const execucao = await primeiraExecucao(partes, { cota: "os-dois-no-limite" });
  const { chamadas, registro } = await retomarPorExecutor(execucao, { cota: "gemini-no-limite" });
  assert.deepEqual(chamadas, { gemini: [], opencode: ["a"], implementador: ["b"] });
  assert.deepEqual(registro.partes.map(quemRodou), [["opencode", TROCA], ["implementador", TROCA]]);
});

test("retomada: a parte de regra espera com o Claude no limite", async () => {
  const execucao = await primeiraExecucao([parteQueEscreve("a", { papel: "regra", revisar: true })], { cota: "os-dois-no-limite" });
  const { chamadas, registro, resultado } = await retomarPorExecutor(execucao, { cota: "claude-no-limite" });
  assert.equal(resultado.codigo, 3);
  assert.deepEqual(chamadas, { gemini: [], opencode: [], implementador: [] });
  assert.equal(registro.partes[0].resumo, "Claude no limite da cota, e a parte pede revisão");
});

test("retomada pela cota: a parte pendente roda quando a cota volta, e fica pendente de novo se ainda estiver no limite", async () => {
  const execucao = await primeiraExecucao([parteQueEscreve("a")], { cota: "os-dois-no-limite" });
  assert.equal(execucao.resultado.codigo, 3);
  const aindaNoLimite = await retomar(execucao, { cota: "os-dois-no-limite" });
  assert.equal(aindaNoLimite.resultado.codigo, 3);
  assert.equal(aindaNoLimite.resultado.situacao, "parou-pela-cota");
  assert.equal(aindaNoLimite.registro.retomadas.length, 1);
  const { resultado, registro, falso } = await retomar(execucao, { roteiro: { a: { arquivos: { "a/x.txt": "1" } } } });
  assert.equal(resultado.codigo, 0);
  assert.deepEqual(falso.estado.chamadas, ["a"]);
  assert.equal(registro.retomadas.length, 2);
  assert.equal(registro.retomadas[1].situacaoAnterior, "parou-pela-cota");
});

test("--seguir-no-limite na retomada roda a parte sem ler a cota", async () => {
  const execucao = await primeiraExecucao([parteQueLe("a")], { cota: "os-dois-no-limite" });
  const { resultado, registro } = await retomar(execucao, {
    cota: "os-dois-no-limite", seguirNoLimite: true, lerCota: async () => { throw new Error("não devia ler a cota"); },
  });
  assert.equal(resultado.codigo, 0);
  assert.equal(registro.retomadas[0].seguirNoLimite, true);
});

test("tudo pronto e o check final vermelho: só o check final roda de novo", async () => {
  const execucao = await primeiraExecucao([parteQueEscreve("a", { arquivos: ["a/", "F1.txt"] }), parteQueEscreve("b", { arquivos: ["b/", "F2.txt"] })], {
    roteiro: { a: { arquivos: { "a/x.txt": "1", "F1.txt": "1" } }, b: { arquivos: { "b/y.txt": "2", "F2.txt": "1" } } },
  });
  assert.equal(execucao.resultado.codigo, 1);
  const { resultado, registro, falso } = await retomar(execucao);
  assert.deepEqual(falso.estado.chamadas, []);
  assert.equal(resultado.codigo, 1);
  assert.equal(registro.checkFinal.verde, false);
  assert.equal(registro.retomadas.length, 1);
});

test("branch de integração ausente: recria da base do registro se nenhuma parte está pronta", async () => {
  const execucao = await primeiraExecucao([parteQueEscreve("a")], { cota: "os-dois-no-limite" });
  await executarGit(["branch", "-D", `alma/${execucao.id}/_integracao`], { cwd: execucao.repo.raiz });
  const { resultado, registro, estados } = await retomar(execucao, { roteiro: { a: { arquivos: { "a/x.txt": "1" } } } });
  assert.equal(resultado.codigo, 0);
  assert.equal(estados.a, "pronta");
  assert.equal(registro.integracao.base, registro.base);
});

test("branch de integração ausente com parte pronta: recusa, sem mudar o registro", async () => {
  const execucao = await primeiraExecucao([parteQueEscreve("a"), parteQueEscreve("b")], { roteiro: { b: { lanca: "caiu" } } });
  await executarGit(["branch", "-D", `alma/${execucao.id}/_integracao`], { cwd: execucao.repo.raiz });
  const antes = await lerRegistro(execucao.pasta);
  await recusa(retomar(execucao), /não existe mais, mas há partes prontas \(a\)/);
  assert.deepEqual(await lerRegistro(execucao.pasta), antes);
});

test("a trava da execução vale do começo ao fim: outro processo vivo a segura, e ela é solta depois", async () => {
  const execucao = await primeiraExecucao([parteQueEscreve("a"), parteQueEscreve("b")], { roteiro: { b: { lanca: "caiu" } } });
  const trava = path.join(execucao.pasta, ARQUIVO_DA_TRAVA);
  await writeFile(trava, JSON.stringify({ pid: process.pid, instante: new Date().toISOString(), token: "de-outro" }));
  const antes = await lerRegistro(execucao.pasta);
  await recusa(retomar(execucao), /já está em andamento/);
  assert.deepEqual(await lerRegistro(execucao.pasta), antes);
  assert.equal(existsSync(trava), true, "a trava do outro não é tocada");
  await rm(trava);
  await retomar(execucao);
  assert.equal(existsSync(trava), false);
  await recusa(retomar(execucao), /já está concluída/);
  assert.equal(existsSync(trava), false, "a recusa também solta a trava");
});

test("recusa quando falta adaptador ou revisor, antes de mudar o registro", async () => {
  const execucao = await primeiraExecucao([parteQueEscreve("a", { revisar: true })], { roteiro: { a: { arquivos: { "a/x.txt": "1" } } } });
  const antes = await lerRegistro(execucao.pasta);
  await recusa(
    retomarExecucao({
      id: execucao.id, raizDoRepo: execucao.repo.raiz, pastaTemporaria: execucao.repo.pastaTemporaria, pastaDasExecucoes: execucao.repo.pastaDasExecucoes,
      montar: async () => ({ adaptadores: { gemini: async () => {} } }),
    }),
    /nenhum revisor/,
  );
  assert.deepEqual(await lerRegistro(execucao.pasta), antes);
});

test("gravação que falha no meio da retomada fecha o registro como erro de infraestrutura, e a retomada seguinte termina", async () => {
  const execucao = await primeiraExecucao([parteQueEscreve("a"), parteQueEscreve("b")], { roteiro: { a: { arquivos: { "a/x.txt": "1" } }, b: { lanca: "caiu" } } });
  let chamadas = 0;
  const gravarQueFalhaTresVezes = async (...argumentos) => {
    chamadas++;
    if (chamadas >= 2 && chamadas <= 4) throw new Error("disco cheio");
    return gravarRegistro(...argumentos);
  };
  const { resultado, registro, falso } = await retomar(execucao, { gravar: gravarQueFalhaTresVezes });
  assert.equal(resultado.situacao, "incompleta");
  assert.equal(resultado.codigo, 1);
  assert.match(registro.motivo, /erro de infraestrutura: disco cheio/);
  assert.equal(registro.retomadas.length, 1);
  assert.deepEqual(falso.estado.chamadas, []);
  const seguinte = await retomar(execucao, { roteiro: { b: { arquivos: { "b/y.txt": "2" } } } });
  assert.equal(seguinte.resultado.codigo, 0);
  assert.equal(seguinte.registro.retomadas.length, 2);
  assert.deepEqual(seguinte.falso.estado.chamadas, ["b"]);
});

test("interrupção durante a retomada fecha como interrompida, e a retomada seguinte termina", async () => {
  const execucao = await primeiraExecucao([parteQueEscreve("a"), parteQueEscreve("b")], { roteiro: { b: { lanca: "caiu" } } });
  const controle = new AbortController();
  const interrompida = await retomar(execucao, { roteiro: { b: { aoRodar: () => { controle.abort(); throw new Error("abortado"); } } }, sinal: controle.signal });
  assert.equal(interrompida.resultado.situacao, "interrompida");
  assert.equal(interrompida.resultado.codigo, 1);
  assert.equal(interrompida.estados.b, "falhou");
  const seguinte = await retomar(execucao, { roteiro: { b: { arquivos: { "b/y.txt": "2" } } } });
  assert.equal(seguinte.resultado.codigo, 0);
  assert.equal(seguinte.registro.retomadas[1].situacaoAnterior, "interrompida");
});

test("dependente de parte aguardando-revisao, sem --refazer, continua bloqueada e nada roda", async () => {
  const execucao = await primeiraExecucao([parteQueEscreve("a", { revisar: true }), parteQueEscreve("b", { dependeDe: ["a"] })], { roteiro: { a: { arquivos: { "a/x.txt": "1" } } } });
  const { estados, falso, resultado } = await retomar(execucao);
  assert.deepEqual(estados, { a: "aguardando-revisao", b: "bloqueada" });
  assert.deepEqual(falso.estado.chamadas, []);
  assert.equal(resultado.codigo, 1);
});

test("parte que só lê, morta em rodando, roda de novo: não há junção que prove o desfecho", async () => {
  const execucao = await primeiraExecucao([parteQueLe("a"), parteQueEscreve("b")], { roteiro: { b: { lanca: "caiu" } } });
  await comoProcessoMorto(execucao, (parte) => { if (parte.id === "a") parte.estado = "rodando"; });
  const { estados, falso, resultado } = await retomar(execucao, { roteiro: { b: { arquivos: { "b/y.txt": "2" } } } });
  assert.deepEqual(estados, { a: "pronta", b: "pronta" });
  assert.deepEqual([...falso.estado.chamadas].sort(), ["a", "b"]);
  assert.equal(resultado.codigo, 0);
});

test("duas retomadas em sequência: as duas ficam no registro, com a situação anterior de cada uma, e as notas não se repetem", async () => {
  const execucao = await primeiraExecucao([parteQueEscreve("a", { arquivos: ["a/"] }), parteQueEscreve("b")], { roteiro: { a: { arquivos: { "a/x.txt": "1" } }, b: { lanca: "caiu" } } });
  const primeira = await retomar(execucao, { roteiro: { b: { lanca: "caiu de novo" } } });
  assert.equal(primeira.resultado.codigo, 1);
  const { resultado, registro } = await retomar(execucao, { roteiro: { b: { arquivos: { "b/y.txt": "2" } } } });
  assert.equal(resultado.codigo, 0);
  assert.deepEqual(registro.retomadas.map((retomada) => retomada.situacaoAnterior), ["incompleta", "incompleta"]);
  assert.equal(new Set(registro.notas).size, registro.notas.length);
});

test("as notas da rodada anterior seguem no registro depois da retomada", async () => {
  const execucao = await primeiraExecucao([parteQueEscreve("a", { revisar: true }), parteQueEscreve("b")], { roteiro: { a: { arquivos: { "a/x.txt": "1" } }, b: { lanca: "caiu" } } });
  const anteriores = (await lerRegistro(execucao.pasta)).notas;
  assert.ok(anteriores.length > 0, "o primeiro registro tem a nota do worktree mantido");
  const { registro } = await retomar(execucao);
  for (const nota of anteriores.filter((nota) => nota.startsWith("a:"))) assert.ok(registro.notas.includes(nota));
});
