import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { after, test } from "node:test";
import { ErroDeExecucao } from "../execucao/erroDeExecucao.mjs";
import { ARQUIVO_DA_TRAVA } from "../execucao/travarExecucao.mjs";
import { FalhaDaPromocao } from "./falhaDaPromocao.mjs";
import { CHECK_QUE_QUER_OS_DOIS, CHECK_VERMELHO, criarCenarioDePromocao, escreverRegistro } from "./promocaoParaTeste.mjs";
import { promoverExecucao } from "./promoverExecucao.mjs";
import { RecusaDaPromocao } from "./recusaDaPromocao.mjs";

const cenarios = [];
async function cenario(opcoes) {
  const c = await criarCenarioDePromocao(opcoes);
  cenarios.push(c);
  return c;
}
after(() => Promise.all(cenarios.map((c) => c.limpar())));

const head = (c) => c.git("rev-parse", "HEAD").then((s) => s.trim());
const status = (c) => c.git("status", "--porcelain", "--untracked-files=all");

/** Nada foi tocado: HEAD igual, árvore limpa, sem promocao no registro, sem trava. */
async function assertIntacto(c, headAntes) {
  assert.equal(await head(c), headAntes);
  assert.equal(await status(c), "");
  assert.equal((await c.lerRegistroGravado()).promocao, undefined);
  assert.equal(existsSync(path.join(c.pastaDaExecucao, ARQUIVO_DA_TRAVA)), false);
}

async function recusa(c, padrao, extra = {}) {
  const antes = await head(c);
  await assert.rejects(promoverExecucao(c.dados(extra)), (erro) => {
    assert.ok(erro instanceof RecusaDaPromocao, `${erro.name}: ${erro.message}`);
    assert.match(erro.message, padrao);
    return true;
  });
  assert.equal(await head(c), antes);
  assert.equal(existsSync(path.join(c.pastaDaExecucao, ARQUIVO_DA_TRAVA)), false);
}

test("promove num commit só, com a árvore da integração, a identidade do dono e sem rodar o check que o final já provou", async () => {
  const c = await cenario({ registro: { check: CHECK_VERMELHO } });
  const antes = await head(c);
  const avisos = [];
  const resultado = await promoverExecucao(c.dados({ avisar: (l) => avisos.push(l), agora: () => new Date("2026-02-03T04:05:06.000Z") }));
  assert.equal(resultado.resultado, "promovida");
  assert.equal(resultado.de, antes);
  assert.equal(resultado.sha, await head(c));
  assert.equal((await c.git("rev-parse", "HEAD^")).trim(), antes);
  assert.equal((await c.git("rev-list", "--count", `${antes}..HEAD`)).trim(), "1");
  assert.equal((await c.git("rev-parse", "HEAD^{tree}")).trim(), (await c.git("rev-parse", `${c.shaDaIntegracao}^{tree}`)).trim());
  assert.equal((await c.git("log", "-1", "--format=%an")).trim(), "Teste");
  const mensagem = await c.git("log", "-1", "--format=%B");
  assert.match(mensagem, /^Entregar o que o plano pede\./);
  assert.match(mensagem, /- uma \(mecanico\)\n- outra \(front\)/);
  assert.equal((await readFile(path.join(c.raiz, "integracao.txt"), "utf8")).replace(/\r\n/g, "\n"), "do plano\n");
  assert.equal(await status(c), "");
  assert.match(avisos.join("\n"), /já provou/);
  assert.equal(existsSync(path.join(c.pastaDaExecucao, "logs", "check-promocao.log")), false);

  const registro = await c.lerRegistroGravado();
  assert.deepEqual(registro.promocao, { branch: "main", de: antes, sha: resultado.sha, instante: "2026-02-03T04:05:06.000Z", nota: null });
  assert.equal(registro.promocaoEmAndamento, null, "a marca de promoção em andamento é zerada no fim");
  assert.equal((await c.git("branch", "--list", c.branchDaIntegracao)).trim(), "", "a limpeza apaga a integração, que já está na main");
  assert.equal(existsSync(path.join(c.pastaDaExecucao, ARQUIVO_DA_TRAVA)), false);
});

test("usa a identidade das variáveis de ambiente do dono no commit", async () => {
  const c = await cenario();
  const guardado = { n: process.env.GIT_AUTHOR_NAME, e: process.env.GIT_AUTHOR_EMAIL };
  process.env.GIT_AUTHOR_NAME = "Dono do Ambiente";
  process.env.GIT_AUTHOR_EMAIL = "dono@ambiente.example";
  try {
    await promoverExecucao(c.dados());
  } finally {
    for (const [nome, valor] of [["GIT_AUTHOR_NAME", guardado.n], ["GIT_AUTHOR_EMAIL", guardado.e]]) {
      if (valor === undefined) delete process.env[nome];
      else process.env[nome] = valor;
    }
  }
  assert.equal((await c.git("log", "-1", "--format=%an <%ae>")).trim(), "Dono do Ambiente <dono@ambiente.example>");
});

test("usa a mensagem do dono quando ela é dada e recusa mensagem vazia", async () => {
  const c = await cenario();
  const antes = await head(c);
  await recusa(c, /mensagem/, { mensagem: "  \n" });
  assert.equal(await status(c), "");
  await promoverExecucao(c.dados({ mensagem: "Minha mensagem\n\ncorpo" }));
  assert.equal((await c.git("log", "-1", "--format=%B")).trim(), "Minha mensagem\n\ncorpo");
  assert.notEqual(await head(c), antes);
});

test("quando a branch andou, roda o check sobre o candidato, promove a árvore mesclada e apaga o worktree do check", async () => {
  const c = await cenario({ registro: { check: CHECK_QUE_QUER_OS_DOIS } });
  await c.commitarNaMain({ "depois.txt": "depois\n" });
  const antes = await head(c);
  const resultado = await promoverExecucao(c.dados());
  assert.equal(resultado.resultado, "promovida");
  assert.equal((await c.git("rev-parse", "HEAD^")).trim(), antes);
  assert.equal(existsSync(path.join(c.raiz, "integracao.txt")) && existsSync(path.join(c.raiz, "depois.txt")), true);
  assert.equal(resultado.nota, null);
  assert.match(await readFile(path.join(c.pastaDaExecucao, "logs", "check-promocao.log"), "utf8"), /^\$ node/);
  assert.equal((await c.git("worktree", "list", "--porcelain")).split("worktree ").length - 1, 1, "só o worktree do dono sobra");
  assert.equal((await c.git("branch", "--list", "alma/exec-1/check-promocao*")).trim(), "");
  assert.equal(await status(c), "");
});

test("check vermelho sobre o candidato não promove, mantém o worktree e a árvore do dono intacta", async () => {
  const c = await cenario({ registro: { check: CHECK_VERMELHO } });
  await c.commitarNaMain({ "depois.txt": "depois\n" });
  const antes = await head(c);
  await assert.rejects(promoverExecucao(c.dados()), (erro) => {
    assert.ok(erro instanceof FalhaDaPromocao);
    assert.match(erro.message, /código 1/);
    const pasta = /worktree do check mantido em (.+)$/.exec(erro.message)?.[1];
    assert.ok(pasta && existsSync(pasta), "o worktree do check fica");
    return true;
  });
  await assertIntacto(c, antes);
  assert.ok((await c.lerRegistroGravado()).ultimaFalhaDePromocao.motivo.includes("código 1"));
});

test("recusa execução que não está concluída", async () => {
  const c = await cenario({ registro: { situacao: "incompleta" } });
  await recusa(c, /não está concluída \(situação: incompleta\)/);
  assert.equal(await status(c), "");
});

test("recusa quando a integração andou depois do registro", async () => {
  const c = await cenario();
  const registro = await c.lerRegistroGravado();
  await escreverRegistro(c.pastaDaExecucao, { ...registro, integracao: { ...registro.integracao, sha: c.base } });
  await recusa(c, /andou depois da execução/);
});

test("recusa execução já promovida e não faz um segundo commit", async () => {
  const c = await cenario();
  await promoverExecucao(c.dados());
  const depois = await head(c);
  await recusa(c, /já foi promovida para main/);
  assert.equal(await head(c), depois);
});

test("recusa HEAD solto", async () => {
  const c = await cenario();
  await c.git("checkout", "-q", "--detach");
  await recusa(c, /solto/);
});

test("recusa quando o HEAD está em outra branch", async () => {
  const c = await cenario();
  await c.git("checkout", "-q", "-b", "outra");
  await recusa(c, /está em outra, e não em main/);
});

test("recusa mudança em arquivo rastreado e arquivo não rastreado, sem tocá-los", async () => {
  const c = await cenario();
  await writeFile(path.join(c.raiz, "a.txt"), "mexido\n");
  await recusa(c, /mudanças ou arquivos não rastreados[\s\S]*a\.txt/);
  assert.equal(await readFile(path.join(c.raiz, "a.txt"), "utf8"), "mexido\n");
  await c.git("checkout", "--", "a.txt");
  await writeFile(path.join(c.raiz, "novo.txt"), "novo\n");
  await recusa(c, /não rastreados[\s\S]*novo\.txt/);
  assert.equal(await readFile(path.join(c.raiz, "novo.txt"), "utf8"), "novo\n");
});

test("recusa arquivo não rastreado que a integração sobrescreveria", async () => {
  const c = await cenario();
  await writeFile(path.join(c.raiz, "integracao.txt"), "meu\n");
  await recusa(c, /não rastreados[\s\S]*integracao\.txt/);
  assert.equal(await readFile(path.join(c.raiz, "integracao.txt"), "utf8"), "meu\n");
});

for (const [nome, preparar, padrao] of [
  ["merge", async (c) => writeFile(path.join(c.raiz, ".git", "MERGE_HEAD"), `${c.base}\n`), /um merge/],
  ["rebase", async (c) => mkdir(path.join(c.raiz, ".git", "rebase-merge")), /um rebase/],
  ["cherry-pick", async (c) => writeFile(path.join(c.raiz, ".git", "CHERRY_PICK_HEAD"), `${c.base}\n`), /um cherry-pick/],
]) {
  test(`recusa com ${nome} em andamento`, async () => {
    const c = await cenario();
    await preparar(c);
    await recusa(c, padrao);
  });
}

test("conflito com a branch recusa listando os arquivos e não toca em nada", async () => {
  const c = await cenario();
  await c.git("checkout", "-q", c.branchDaIntegracao);
  await c.commitarNaMain({ "a.txt": "da integração\n" }, "integração mexe em a");
  await c.git("checkout", "-q", "main");
  const registro = await c.lerRegistroGravado();
  await escreverRegistro(c.pastaDaExecucao, { ...registro, integracao: { ...registro.integracao, sha: (await c.git("rev-parse", c.branchDaIntegracao)).trim() } });
  await c.commitarNaMain({ "a.txt": "da main\n" }, "main mexe em a");
  await recusa(c, /conflita com main em: a\.txt/);
  assert.equal(await readFile(path.join(c.raiz, "a.txt"), "utf8"), "da main\n");
  assert.equal(await status(c), "");
});

test("nada a promover quando a branch já tem a integração: não commita e registra que a branch já tinha o conteúdo", async () => {
  const c = await cenario();
  await c.git("merge", "-q", "--ff-only", c.branchDaIntegracao);
  const antes = await head(c);
  assert.deepEqual(await promoverExecucao(c.dados({ agora: () => new Date("2026-03-04T05:06:07.000Z") })), { resultado: "nada-a-promover", sobras: [] });
  assert.equal(await head(c), antes);
  assert.deepEqual((await c.lerRegistroGravado()).promocao, { branch: "main", de: antes, sha: antes, instante: "2026-03-04T05:06:07.000Z", nota: "a branch já tinha este conteúdo" });
});

test("commit feito e registro não gravado: rodar de novo grava a promoção com o sha do HEAD", async () => {
  const c = await cenario();
  const { sha } = await promoverExecucao(c.dados());
  const { promocao, promocaoEmAndamento, ...semPromocao } = await c.lerRegistroGravado();
  await escreverRegistro(c.pastaDaExecucao, semPromocao);
  await c.git("branch", c.branchDaIntegracao, c.shaDaIntegracao); // sem o registro, a limpeza não teria rodado
  assert.deepEqual(await promoverExecucao(c.dados()), { resultado: "nada-a-promover", sobras: [] });
  const gravada = (await c.lerRegistroGravado()).promocao;
  assert.equal(gravada.sha, sha);
  assert.equal(gravada.nota, "a branch já tinha este conteúdo");
});

test("hook que recusa: guarda o estado num stash, volta ao HEAD e anota o stash no registro", async () => {
  const c = await cenario();
  await c.escreverHook("pre-commit", ['echo "hook: não pode" >&2', "exit 1"]);
  const antes = await head(c);
  const erro = await promoverExecucao(c.dados()).then(() => null, (e) => e);
  assert.ok(erro instanceof FalhaDaPromocao, String(erro));
  assert.match(erro.message, /código 1/);
  assert.match(erro.stash, /^[0-9a-f]{40}$/);
  await assertIntacto(c, antes);
  assert.equal((await c.git("cat-file", "-t", erro.stash)).trim(), "commit");
  assert.equal((await c.git("show", `${erro.stash}:integracao.txt`)), "do plano\n");
  assert.match(await c.git("stash", "list"), /alma: estado antes de desfazer a promoção de exec-1/);
  assert.equal(existsSync(path.join(c.raiz, "integracao.txt")), false);
  assert.match(await readFile(path.join(c.pastaDaExecucao, "logs", "promocao-commit.log"), "utf8"), /hook: não pode/);
  const registro = await c.lerRegistroGravado();
  assert.equal(registro.ultimaFalhaDePromocao.stash, erro.stash);
  assert.equal(registro.promocao, undefined);
  assert.equal((await c.git("branch", "--list", c.branchDaIntegracao)).trim() !== "", true);
});

test("hook que muda a árvore: promove e avisa quais arquivos o check não cobriu", async () => {
  const c = await cenario();
  await c.escreverHook("pre-commit", ['echo "formatado" >> a.txt', "git add a.txt"]);
  const resultado = await promoverExecucao(c.dados());
  assert.equal(resultado.resultado, "promovida");
  assert.match(resultado.nota, /o check não cobriu: a\.txt/);
  assert.equal((await c.lerRegistroGravado()).promocao.nota, resultado.nota);
  assert.match(await readFile(path.join(c.raiz, "a.txt"), "utf8"), /formatado/);
});

test("hook que muda arquivo sem adicioná-lo ao commit: avisa a mudança solta", async () => {
  const c = await cenario();
  await c.escreverHook("pre-commit", ['echo "solto" >> a.txt']);
  const resultado = await promoverExecucao(c.dados());
  assert.match(resultado.nota, /fora do commit:\n M a\.txt/);
});

test("hook que cria arquivo e recusa: o reset leva o que foi rastreado e o aviso lista o que sobrou", async () => {
  const c = await cenario();
  await c.escreverHook("pre-commit", ['echo "x" > lixo-do-hook.txt', "exit 1"]);
  const erro = await promoverExecucao(c.dados()).then(() => null, (e) => e);
  assert.ok(erro instanceof FalhaDaPromocao);
  assert.match(erro.message, /sobraram arquivos que o hook criou:\n\?\? lixo-do-hook\.txt/);
  assert.equal(existsSync(path.join(c.raiz, "integracao.txt")), false);
});

test("execução inexistente é recusada sem criar a pasta", async () => {
  const c = await cenario();
  await assert.rejects(promoverExecucao(c.dados({ execucao: "nao-existe" })), (erro) => erro instanceof ErroDeExecucao && /não existe/.test(erro.message));
  assert.equal(existsSync(path.join(c.pastaDasExecucoes, "nao-existe")), false);
});

test("trava de outro processo vivo recusa antes de ler o registro", async () => {
  const c = await cenario();
  await writeFile(path.join(c.pastaDaExecucao, "execucao.json"), "{ quebrado");
  await writeFile(path.join(c.pastaDaExecucao, ARQUIVO_DA_TRAVA), JSON.stringify({ pid: process.pid, instante: "2026-01-01T00:00:00.000Z", token: "de-outro" }));
  await assert.rejects(promoverExecucao(c.dados()), (erro) => erro instanceof ErroDeExecucao && /já está em andamento/.test(erro.message));
  assert.equal(JSON.parse(await readFile(path.join(c.pastaDaExecucao, ARQUIVO_DA_TRAVA), "utf8")).token, "de-outro", "a trava alheia fica");
});

test("a trava é liberada depois de uma recusa e de uma falha", async () => {
  const c = await cenario({ registro: { situacao: "incompleta" } });
  await recusa(c, /não está concluída/);
  assert.deepEqual((await readdir(c.pastaDaExecucao)).filter((nome) => nome.startsWith("execucao.trava")), []);
});
