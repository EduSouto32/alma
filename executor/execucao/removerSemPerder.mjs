// Remove o worktree de uma parte que já terminou bem. Se o removerWorktree recusar (mudança solta, commit sem outra
// referência), o worktree fica e o motivo volta como nota para o registro: o trabalho já está na integração.
import { removerWorktree } from "../worktrees/removerWorktree.mjs";

/** @returns {Promise<string | null>} nota se o worktree ficou; null se saiu */
export async function removerSemPerder(dados) {
  try {
    await removerWorktree(dados);
    return null;
  } catch (erro) {
    return `worktree mantido para inspeção: ${erro.message}`;
  }
}
