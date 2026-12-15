// Montadores dos testes da promoção: repositório git real com uma execução concluída (integração, registro) e hooks reais.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { pastaDasExecucoes } from "../execution/pastaDasExecucoes.mjs";
import { executarGit } from "../worktrees/executarGit.mjs";
import { criarRepositorioParaTeste } from "../worktrees/repositorioParaTeste.mjs";

export const CHECK_VERDE = 'node -e "process.exit(0)"';
export const CHECK_VERMELHO = 'node -e "process.exit(1)"';
/** Passa só quando o candidato tem os dois arquivos: o que a integração trouxe e o que a branch ganhou depois. */
export const CHECK_QUE_QUER_OS_DOIS = `node -e "const f=require('fs');process.exit(f.existsSync('integracao.txt')&&f.existsSync('depois.txt')?0:1)"`;

/**
 * Um repositório de dono (branch main) com a execução `id` concluída: a integração acrescenta integracao.txt a partir de main.
 * `registro` sobrescreve campos do registro (situacao, check, checkFinal...).
 */
export async function criarCenarioDePromocao({ id = "exec-1", arquivosDaIntegracao = { "integracao.txt": "do plano\n" }, registro = {} } = {}) {
  const repo = await criarRepositorioParaTeste();
  const git = (...argumentos) => executarGit(argumentos, { cwd: repo.raiz });
  const base = (await git("rev-parse", "HEAD")).trim();
  const branchDaIntegracao = `alma/${id}/_integracao`;
  await git("checkout", "-q", "-b", branchDaIntegracao);
  await escrever(repo.raiz, arquivosDaIntegracao);
  await git("add", ".");
  await git("commit", "-q", "-m", "integração");
  const sha = (await git("rev-parse", "HEAD")).trim();
  await git("checkout", "-q", "main");

  const pastaDasExec = pastaDasExecucoes(repo.raiz);
  const pastaDaExecucao = path.join(pastaDasExec, id);
  const completo = {
    id,
    objetivo: "Entregar o que o plano pede.",
    check: CHECK_VERDE,
    base,
    seguirNoLimite: false,
    inicio: "2026-01-01T00:00:00.000Z",
    partes: [{ id: "uma", papel: "mecanico", estado: "pronta" }, { id: "outra", papel: "front", estado: "pronta" }],
    situacao: "concluida",
    integracao: { branch: branchDaIntegracao, base, sha },
    checkFinal: { verde: true },
    ...registro,
  };
  await mkdir(pastaDaExecucao, { recursive: true });
  await escreverRegistro(pastaDaExecucao, completo);
  return {
    ...repo, id, git, base, branchDaIntegracao, shaDaIntegracao: sha, pastaDasExecucoes: pastaDasExec, pastaDaExecucao,
    dados: (extra = {}) => ({ raizDoRepo: repo.raiz, pastaTemporaria: repo.pastaTemporaria, pastaDasExecucoes: pastaDasExec, execucao: id, branch: "main", ...extra }),
    lerRegistroGravado: async () => JSON.parse(await readFile(path.join(pastaDaExecucao, "execucao.json"), "utf8")),
    commitarNaMain: async (arquivos, mensagem = "a branch andou") => {
      await escrever(repo.raiz, arquivos);
      await git("add", ".");
      await git("commit", "-q", "-m", mensagem);
    },
    escreverHook: (nome, linhas) => escreverHook(repo.raiz, nome, linhas),
  };
}

async function escrever(raiz, arquivos) {
  for (const [nome, conteudo] of Object.entries(arquivos)) {
    await mkdir(path.dirname(path.join(raiz, nome)), { recursive: true });
    await writeFile(path.join(raiz, nome), conteudo);
  }
}

export const escreverRegistro = (pastaDaExecucao, registro) => writeFile(path.join(pastaDaExecucao, "execucao.json"), `${JSON.stringify(registro, null, 2)}\n`);

/** Um hook real do repositório, em sh (o git no Windows também o roda). */
async function escreverHook(raiz, nome, linhas) {
  const caminho = path.join(raiz, ".git", "hooks", nome);
  await mkdir(path.dirname(caminho), { recursive: true });
  await writeFile(caminho, `#!/bin/sh\n${linhas.join("\n")}\n`, { mode: 0o755 });
}
