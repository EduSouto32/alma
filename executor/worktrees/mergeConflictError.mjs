// Erro esperado: a parte conflita com o que já está na integração.
import { WorktreeError } from "./worktreeError.mjs";

export class MergeConflictError extends WorktreeError {
  /** @param {{ branchDaParte: string, branchDaIntegracao: string, arquivos: string[] }} dados */
  constructor({ branchDaParte, branchDaIntegracao, arquivos }) {
    super(`${branchDaParte} conflita com ${branchDaIntegracao} em: ${arquivos.join(", ")}`);
    this.name = "MergeConflictError";
    this.arquivos = arquivos;
  }
}
