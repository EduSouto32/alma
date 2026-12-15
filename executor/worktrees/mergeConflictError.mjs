// Expected error: the part conflicts with what is already in the integration.
import { WorktreeError } from "./worktreeError.mjs";

export class MergeConflictError extends WorktreeError {
  /** @param {{ branchDaParte: string, branchDaIntegracao: string, arquivos: string[] }} dados */
  constructor({ branchDaParte, branchDaIntegracao, arquivos }) {
    super(`${branchDaParte} conflicts with ${branchDaIntegracao} in: ${arquivos.join(", ")}`);
    this.name = "MergeConflictError";
    this.arquivos = arquivos;
  }
}
