// Cria o worktree próprio de uma parte, numa branch nova alma/<execucao>/<parte>, a partir do SHA da base.
import { existsSync } from "node:fs";
import { ErroDeWorktree } from "./erroDeWorktree.mjs";
import { executarGit, PRAZO_LONGO_EM_MS } from "./executarGit.mjs";
import { localDoWorktree } from "./localDoWorktree.mjs";
import { resolverBase } from "./resolverBase.mjs";

export async function criarWorktree({ raizDoRepo, execucao, parte, pastaTemporaria, tentativa, base = "HEAD", git = executarGit }) {
  const { pasta, branch } = localDoWorktree({ raizDoRepo, execucao, parte, pastaTemporaria, tentativa });
  if (existsSync(pasta)) throw new ErroDeWorktree(`a pasta ${pasta} já existe`);
  const existente = await git(["branch", "--list", branch], { cwd: raizDoRepo });
  if (existente.trim() !== "") throw new ErroDeWorktree(`a branch ${branch} já existe`);
  const sha = await resolverBase({ raizDoRepo, base, git });
  await git(["worktree", "add", "-b", branch, pasta, sha], { cwd: raizDoRepo, prazoEmMs: PRAZO_LONGO_EM_MS });
  return { pasta, branch };
}
