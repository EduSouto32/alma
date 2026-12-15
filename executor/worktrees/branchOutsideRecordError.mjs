// Erro esperado: a branch da parte andou depois do registro (um commit do check ou de processo que sobrou),
// então ela não é mais o que foi conferido e revisado.
import { WorktreeError } from "./worktreeError.mjs";

export class BranchOutsideRecordError extends WorktreeError {
  /** @param {{ branchDaParte: string, registrado: string, atual: string }} dados */
  constructor({ branchDaParte, registrado, atual }) {
    super(`a branch ${branchDaParte} está em ${atual}, mas o trabalho registrado e conferido é ${registrado}`);
    this.name = "BranchOutsideRecordError";
    this.registrado = registrado;
    this.atual = atual;
  }
}
