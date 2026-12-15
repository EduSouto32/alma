// Expected error: the part touched a path that is not its own, a secret file, or created a symlink or nested repository.
import { WorktreeError } from "./worktreeError.mjs";

export class PartOutOfScopeError extends WorktreeError {
  /** @param {{ foraDoEscopo: string[], segredos: string[], modosProibidos?: string[] }} caminhos */
  constructor({ foraDoEscopo, segredos, modosProibidos = [] }) {
    const parts = [];
    if (foraDoEscopo.length > 0) parts.push(`outside the part's files: ${foraDoEscopo.join(", ")}`);
    if (segredos.length > 0) parts.push(`secret files: ${segredos.join(", ")}`);
    if (modosProibidos.length > 0) parts.push(`symlink or nested repository: ${modosProibidos.join(", ")}`);
    super(`the part changed paths it may not (${parts.join("; ")})`);
    this.name = "PartOutOfScopeError";
    this.foraDoEscopo = foraDoEscopo;
    this.segredos = segredos;
    this.modosProibidos = modosProibidos;
  }
}
