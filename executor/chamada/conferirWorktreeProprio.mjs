// Quem implementa trabalha num worktree próprio, nunca no checkout principal do dono.
import path from "node:path";
import { executarGit } from "../worktrees/executarGit.mjs";
import { ErroDeChamada } from "./erroDeChamada.mjs";

/** @param {string} pasta @param {typeof executarGit} [git] @throws {ErroDeChamada} */
export async function conferirWorktreeProprio(pasta, git = executarGit) {
  const saida = await git(["rev-parse", "--path-format=absolute", "--git-dir", "--git-common-dir"], { cwd: pasta });
  const [doWorktree, comum] = saida.trim().split(/\r?\n/).map((caminho) => path.resolve(caminho));
  if (doWorktree === comum) {
    throw new ErroDeChamada(`${pasta} é o checkout principal: o modo implementacao só roda num worktree próprio (git worktree add)`);
  }
}
