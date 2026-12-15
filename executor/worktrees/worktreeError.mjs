// Erro esperado do ciclo de vida dos worktrees (id inválido, pasta ou branch já existe, trabalho a perder).

export class WorktreeError extends Error {
  constructor(mensagem) {
    super(mensagem);
    this.name = "WorktreeError";
  }
}
