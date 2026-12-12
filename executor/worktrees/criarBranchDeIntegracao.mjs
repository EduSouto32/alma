// Cria a branch de integração da execução, a partir do SHA da base. As partes são juntadas nela, nunca na base.
import { ErroDeWorktree } from "./erroDeWorktree.mjs";
import { executarGit } from "./executarGit.mjs";
import { nomeDaBranchDeIntegracao } from "./nomeDaBranchDeIntegracao.mjs";
import { resolverBase } from "./resolverBase.mjs";

/** @returns {Promise<{ branch: string, sha: string }>} */
export async function criarBranchDeIntegracao({ raizDoRepo, execucao, base = "HEAD", git = executarGit }) {
  const branch = nomeDaBranchDeIntegracao(execucao);
  const existente = await git(["branch", "--list", branch], { cwd: raizDoRepo });
  if (existente.trim() !== "") throw new ErroDeWorktree(`a branch ${branch} já existe`);
  const sha = await resolverBase({ raizDoRepo, base, git });
  await git(["branch", branch, sha], { cwd: raizDoRepo });
  return { branch, sha };
}
