// Quem implementa trabalha num worktree próprio, nunca no checkout principal do dono.
import path from "node:path";
import { runGit } from "../worktrees/runGit.mjs";
import { CallError } from "./callError.mjs";

/** @param {string} pasta @param {typeof runGit} [git] @throws {CallError} */
export async function checkOwnWorktree(pasta, git = runGit) {
  const saida = await git(["rev-parse", "--path-format=absolute", "--git-dir", "--git-common-dir"], { cwd: pasta });
  const [doWorktree, comum] = saida.trim().split(/\r?\n/).map((caminho) => path.resolve(caminho));
  if (doWorktree === comum) {
    throw new CallError(`${pasta} é o checkout principal: o modo implementacao só roda num worktree próprio (git worktree add)`);
  }
}
