import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { after, test } from "node:test";
import { executarGit } from "../worktrees/executarGit.mjs";
import { aprovarParte } from "./aprovarParte.mjs";
import { ErroDeExecucao } from "./erroDeExecucao.mjs";
import { executarPlano } from "./executarPlano.mjs";
import { criarAdaptadorFalso, criarRepositorioComCheck, criarRevisorFalso, parteQueEscreve, planoDeTeste, veredito } from "./execucaoParaTeste.mjs";
import { lerRegistro } from "./lerRegistro.mjs";
import { travarExecucao } from "./travarExecucao.mjs";

const repos = [];
after(() => Promise.all(repos.map((repo) => repo.limpar())));

/** Uma execução real em que a parte "a" (revisar: true) termina aguardando-revisao (revisor NAO_PROVADO). */
async function execucaoAguardando({ partes = [parteQueEscreve("a", { revisar: true })], roteiro = { a: { arquivos: { "a/x.txt": "1" } } } } = {}) {
  const repo = await criarRepositorioComCheck();
  repos.push(repo);
  const resultado = await executarPlano({
    plano: planoDeTeste(partes),
    raizDoRepo: repo.raiz,
    pastaTemporaria: repo.pastaTemporaria,
    pastaDasExecucoes: repo.pastaDasExecucoes,
    adaptadores: { gemini: criarAdaptadorFalso(roteiro).adaptador },
    base: "main",
    lerCota: async () => "normal",
    revisor: criarRevisorFalso([veredito("NAO_PROVADO", [], "não deu para rodar")]).revisor,
  });
  const aprovar = (mudancas = {}) => aprovarParte({
    raizDoRepo: repo.raiz, pastaTemporaria: repo.pastaTemporaria, pastaDasExecucoes: repo.pastaDasExecucoes, execucao: resultado.id, parte: "a", ...mudancas,
  });
  const worktree = path.join(path.dirname(repo.raiz), "repo.worktrees", resultado.id, "a");
  const branchDaParte = `alma/${resultado.id}/a`;
  const registro = () => lerRegistro(resultado.pastaDaExecucao);
  const naIntegracao = async () => (await executarGit(["ls-tree", "-r", "--name-only", resultado.branchDaIntegracao], { cwd: repo.raiz })).split("\n");
  return { repo, resultado, aprovar, worktree, branchDaParte, registro, naIntegracao };
}

const parteDe = async (registro, id = "a") => (await registro()).partes.find((parte) => parte.id === id);

test("aprova a parte aguardando-revisao: junta o commit registrado, marca pronta, anota a aprovação e tira o worktree", async () => {
  const { aprovar, registro, naIntegracao, worktree, branchDaParte, repo, resultado } = await execucaoAguardando();
  const antes = await parteDe(registro);
  assert.equal(antes.estado, "aguardando-revisao");
  assert.ok(!(await naIntegracao()).includes("a/x.txt"));

  const resposta = await aprovar({ agora: () => new Date("2030-01-02T03:04:05.000Z") });
  assert.deepEqual(resposta, { aprovada: true, nota: null });

  const depois = await parteDe(registro);
  assert.equal(depois.estado, "pronta");
  assert.deepEqual(depois.aprovacao, { instante: "2030-01-02T03:04:05.000Z" });
  assert.equal(depois.sha, antes.sha);
  assert.match(depois.resumo, /NAO_PROVADO/);
  assert.match(depois.resumo, /aprovada à mão$/);
  assert.ok((await naIntegracao()).includes("a/x.txt"));
  assert.equal(existsSync(worktree), false);
  assert.equal((await executarGit(["branch", "--list", branchDaParte], { cwd: repo.raiz })).trim(), "");
  assert.equal(existsSync(path.join(resultado.pastaDaExecucao, "execucao.trava")), false, "a trava é liberada");
});

test("parte que não está aguardando-revisao: recusa dizendo o estado atual e nada muda", async () => {
  const repo = await criarRepositorioComCheck();
  repos.push(repo);
  const resultado = await executarPlano({
    plano: planoDeTeste([parteQueEscreve("a", { revisar: true })]),
    raizDoRepo: repo.raiz, pastaTemporaria: repo.pastaTemporaria, pastaDasExecucoes: repo.pastaDasExecucoes,
    adaptadores: { gemini: criarAdaptadorFalso({ a: { arquivos: { "a/x.txt": "1" } } }).adaptador },
    base: "main", lerCota: async () => "normal", revisor: criarRevisorFalso([veredito("PASSOU")]).revisor,
  });
  await assert.rejects(
    aprovarParte({ raizDoRepo: repo.raiz, pastaTemporaria: repo.pastaTemporaria, pastaDasExecucoes: repo.pastaDasExecucoes, execucao: resultado.id, parte: "a" }),
    (erro) => erro instanceof ErroDeExecucao && /está pronta/.test(erro.message),
  );
});

test("parte inexistente e execução inexistente: ErroDeExecucao", async () => {
  const { aprovar } = await execucaoAguardando();
  await assert.rejects(aprovar({ parte: "zzz" }), (erro) => erro instanceof ErroDeExecucao && /"zzz" não existe/.test(erro.message));
  await assert.rejects(aprovar({ execucao: "20990101-000000-nao-existe" }), (erro) => erro instanceof ErroDeExecucao && /não existe/.test(erro.message));
  await assert.rejects(aprovar({ execucao: "../fora" }), ErroDeExecucao);
});

test("a branch andou depois do registro: nada é juntado, a parte continua aguardando-revisao e a mensagem diz o que fazer", async () => {
  const { aprovar, registro, naIntegracao, worktree, branchDaParte, repo, resultado } = await execucaoAguardando();
  const antes = await parteDe(registro);
  await executarGit(["-c", "user.name=x", "-c", "user.email=x@example.com", "commit", "--allow-empty", "-m", "depois"], { cwd: worktree });
  const andou = (await executarGit(["rev-parse", branchDaParte], { cwd: repo.raiz })).trim();
  assert.notEqual(andou, antes.sha);

  const resposta = await aprovar();
  assert.equal(resposta.aprovada, false);
  assert.match(resposta.motivo, /não juntada: a branch .* está em/);
  assert.match(resposta.motivo, /continua aguardando-revisao/);
  assert.ok(resposta.motivo.includes(antes.sha), "diz o sha registrado");
  assert.ok(resposta.motivo.includes(`volte a branch ${branchDaParte} a ele no worktree`));
  assert.ok(resposta.motivo.includes(`node executor/retomar.mjs ${resultado.id} --refazer a`));
  const depois = await parteDe(registro);
  assert.equal(depois.estado, "aguardando-revisao");
  assert.equal(depois.aprovacao, undefined);
  assert.ok(!(await naIntegracao()).includes("a/x.txt"));
  assert.equal(existsSync(worktree), true);
});

test("conflito com a integração: nada é juntado e a parte continua aguardando-revisao", async () => {
  const { aprovar, registro, naIntegracao, worktree, resultado, repo } = await execucaoAguardando();
  const antes = await parteDe(registro);
  const pastaDoOutro = path.join(path.dirname(repo.raiz), "outro-na-integracao");
  const git = (pasta, ...argumentos) => executarGit(["-c", "user.name=x", "-c", "user.email=x@example.com", ...argumentos], { cwd: pasta });
  await git(repo.raiz, "worktree", "add", pastaDoOutro, resultado.branchDaIntegracao);
  await mkdir(path.join(pastaDoOutro, "a"), { recursive: true });
  await writeFile(path.join(pastaDoOutro, "a/x.txt"), "outro conteúdo");
  await git(pastaDoOutro, "add", ".");
  await git(pastaDoOutro, "commit", "-m", "outro");
  await git(repo.raiz, "worktree", "remove", pastaDoOutro);

  const resposta = await aprovar();
  assert.equal(resposta.aprovada, false);
  assert.match(resposta.motivo, /não juntada: .* conflita com .* em: a\/x\.txt/);
  assert.match(resposta.motivo, /continua aguardando-revisao/);
  assert.ok(resposta.motivo.includes(`node executor/retomar.mjs ${resultado.id} --refazer a`));
  assert.doesNotMatch(resposta.motivo, /Resolva/);
  const depois = await parteDe(registro);
  assert.equal(depois.estado, "aguardando-revisao");
  assert.equal(depois.sha, antes.sha);
  assert.equal(await executarGit(["show", `${resultado.branchDaIntegracao}:a/x.txt`], { cwd: repo.raiz }), "outro conteúdo");
  assert.ok((await naIntegracao()).includes("a/x.txt"));
  assert.equal(existsSync(worktree), true);
});

test("segunda aprovação da mesma parte: recusa, porque ela já está pronta", async () => {
  const { aprovar } = await execucaoAguardando();
  assert.equal((await aprovar()).aprovada, true);
  await assert.rejects(aprovar(), (erro) => erro instanceof ErroDeExecucao && /está pronta/.test(erro.message));
});

test("mudança solta no worktree não entra na junção: a parte fica pronta, o worktree fica e a nota avisa", async () => {
  const { aprovar, registro, naIntegracao, worktree } = await execucaoAguardando();
  await writeFile(path.join(worktree, "solto.txt"), "não commitado");
  const resposta = await aprovar();
  assert.equal(resposta.aprovada, true);
  assert.match(resposta.nota, /worktree mantido para inspeção/);
  const depois = await parteDe(registro);
  assert.equal(depois.estado, "pronta");
  assert.match(depois.resumo, /aprovada à mão\nworktree mantido para inspeção/);
  const arquivos = await naIntegracao();
  assert.ok(arquivos.includes("a/x.txt"));
  assert.ok(!arquivos.includes("solto.txt"));
  assert.equal(existsSync(path.join(worktree, "solto.txt")), true);
});

test("execução travada por outro processo: recusa sem alterar o registro", async () => {
  const { aprovar, registro, resultado, naIntegracao } = await execucaoAguardando();
  const trava = await travarExecucao(resultado.pastaDaExecucao);
  try {
    await assert.rejects(aprovar(), (erro) => erro instanceof ErroDeExecucao && /já está em andamento/.test(erro.message));
  } finally {
    await trava.liberar();
  }
  assert.equal((await parteDe(registro)).estado, "aguardando-revisao");
  assert.ok(!(await naIntegracao()).includes("a/x.txt"));
});

test("parte aguardando-revisao sem worktree ou commit registrados: recusa", async () => {
  const { aprovar, resultado } = await execucaoAguardando();
  const caminho = path.join(resultado.pastaDaExecucao, "execucao.json");
  const registro = JSON.parse(await readFile(caminho, "utf8"));
  registro.partes[0].sha = null;
  await writeFile(caminho, JSON.stringify(registro));
  await assert.rejects(aprovar(), (erro) => erro instanceof ErroDeExecucao && /não tem worktree e commit registrados/.test(erro.message) && /retomar\.mjs .* --refazer a/.test(erro.message));
});

test("a gravação do registro falha depois da junção: a junção fica, o registro continua aguardando-revisao e a mensagem aponta o retomar", async () => {
  const { aprovar, registro, naIntegracao, resultado } = await execucaoAguardando();
  const falhaDoDisco = new Error("disco cheio");
  await assert.rejects(
    aprovar({ gravar: async () => { throw falhaDoDisco; } }),
    (erro) => !(erro instanceof ErroDeExecucao)
      && erro.message === `a parte já está na integração, mas o registro não foi gravado; rode node executor/retomar.mjs ${resultado.id}`
      && erro.cause === falhaDoDisco,
  );
  assert.ok((await naIntegracao()).includes("a/x.txt"));
  assert.equal((await parteDe(registro)).estado, "aguardando-revisao");
  assert.equal(existsSync(path.join(resultado.pastaDaExecucao, "execucao.trava")), false, "a trava é liberada");
});
