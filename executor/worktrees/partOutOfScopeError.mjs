// Erro esperado: a parte mexeu em caminho que não é dela, em arquivo de segredo, ou criou symlink/repositório aninhado.
import { WorktreeError } from "./worktreeError.mjs";

export class PartOutOfScopeError extends WorktreeError {
  /** @param {{ foraDoEscopo: string[], segredos: string[], modosProibidos?: string[] }} caminhos */
  constructor({ foraDoEscopo, segredos, modosProibidos = [] }) {
    const partes = [];
    if (foraDoEscopo.length > 0) partes.push(`fora dos arquivos da parte: ${foraDoEscopo.join(", ")}`);
    if (segredos.length > 0) partes.push(`arquivos de segredo: ${segredos.join(", ")}`);
    if (modosProibidos.length > 0) partes.push(`symlink ou repositório aninhado: ${modosProibidos.join(", ")}`);
    super(`a parte mexeu em caminhos que não pode (${partes.join("; ")})`);
    this.name = "PartOutOfScopeError";
    this.foraDoEscopo = foraDoEscopo;
    this.segredos = segredos;
    this.modosProibidos = modosProibidos;
  }
}
