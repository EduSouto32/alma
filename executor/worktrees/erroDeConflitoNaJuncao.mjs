// Erro esperado: a parte conflita com o que já está na integração.
import { ErroDeWorktree } from "./erroDeWorktree.mjs";

export class ErroDeConflitoNaJuncao extends ErroDeWorktree {
  /** @param {{ branchDaParte: string, branchDaIntegracao: string, arquivos: string[] }} dados */
  constructor({ branchDaParte, branchDaIntegracao, arquivos }) {
    super(`${branchDaParte} conflita com ${branchDaIntegracao} em: ${arquivos.join(", ")}`);
    this.name = "ErroDeConflitoNaJuncao";
    this.arquivos = arquivos;
  }
}
