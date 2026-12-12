// Erro esperado: a branch da parte andou depois do registro (um commit do check ou de processo que sobrou),
// então ela não é mais o que foi conferido e revisado.
import { ErroDeWorktree } from "./erroDeWorktree.mjs";

export class ErroDeBranchForaDoRegistrado extends ErroDeWorktree {
  /** @param {{ branchDaParte: string, registrado: string, atual: string }} dados */
  constructor({ branchDaParte, registrado, atual }) {
    super(`a branch ${branchDaParte} está em ${atual}, mas o trabalho registrado e conferido é ${registrado}`);
    this.name = "ErroDeBranchForaDoRegistrado";
    this.registrado = registrado;
    this.atual = atual;
  }
}
