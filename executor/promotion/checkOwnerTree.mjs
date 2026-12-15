// Confere que a árvore do dono está parada e limpa na branch pedida, antes de qualquer mudança nela.
import { existsSync } from "node:fs";
import path from "node:path";
import { GitError } from "../worktrees/gitError.mjs";
import { runGit, LONG_TIMEOUT_MS } from "../worktrees/runGit.mjs";
import { PromotionRejection } from "./promotionRejection.mjs";

const OPERACOES_EM_ANDAMENTO = [
  ["MERGE_HEAD", "um merge"],
  ["rebase-merge", "um rebase"],
  ["rebase-apply", "um rebase"],
  ["CHERRY_PICK_HEAD", "um cherry-pick"],
  ["REVERT_HEAD", "um revert"],
];

async function operacaoEmAndamento(git, raizDoRepo) {
  for (const [nome, descricao] of OPERACOES_EM_ANDAMENTO) {
    const caminho = (await git(["rev-parse", "--git-path", nome], { cwd: raizDoRepo })).trim();
    if (existsSync(path.resolve(raizDoRepo, caminho))) return descricao;
  }
  return null;
}

/** @returns {Promise<string[]>} as linhas do status (mudanças e arquivos não rastreados; ignorados não contam) */
export async function readTreeChanges(git, raizDoRepo) {
  const saida = await git(["status", "--porcelain", "--untracked-files=all", "--ignore-submodules=none"], { cwd: raizDoRepo, prazoEmMs: LONG_TIMEOUT_MS });
  return saida.split(/\r?\n/).filter((linha) => linha.trim() !== "");
}

/**
 * @returns {Promise<string>} o commit de HEAD
 * @throws {PromotionRejection}
 */
export async function checkOwnerTree({ raizDoRepo, branch, git = runGit }) {
  let atual;
  try {
    atual = (await git(["symbolic-ref", "--quiet", "HEAD"], { cwd: raizDoRepo })).trim();
  } catch (erro) {
    if (erro instanceof GitError && erro.cause?.code === 1) {
      throw new PromotionRejection(`o HEAD de ${raizDoRepo} está solto (sem branch); entre em ${branch} antes de promover`);
    }
    throw erro;
  }
  if (atual !== `refs/heads/${branch}`) {
    throw new PromotionRejection(`${raizDoRepo} está em ${atual.replace(/^refs\/heads\//, "")}, e não em ${branch}; entre em ${branch} antes de promover`);
  }
  const andamento = await operacaoEmAndamento(git, raizDoRepo);
  if (andamento) throw new PromotionRejection(`há ${andamento} em andamento em ${raizDoRepo}; conclua ou aborte antes de promover`);
  const mudancas = await readTreeChanges(git, raizDoRepo);
  if (mudancas.length > 0) {
    const recusa = new PromotionRejection(`a árvore de ${raizDoRepo} tem mudanças ou arquivos não rastreados; guarde-os antes de promover:\n${mudancas.join("\n")}`);
    recusa.porMudancasNaArvore = true;
    throw recusa;
  }
  return (await git(["rev-parse", "--verify", "HEAD^{commit}"], { cwd: raizDoRepo })).trim();
}
