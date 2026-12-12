// Onde mora uma execução: <pastaDasExecucoes>/<id>. Função pura; recusa id fora da forma do id.
import path from "node:path";
import { ErroDeExecucao } from "./erroDeExecucao.mjs";
import { FORMA_DO_ID } from "./formaDoIdDaExecucao.mjs";

/**
 * @param {string} pastaDasExecucoes
 * @param {string} id
 */
export function localDaExecucao(pastaDasExecucoes, id) {
  if (typeof id !== "string" || !FORMA_DO_ID.test(id)) {
    throw new ErroDeExecucao(`id inválido (${JSON.stringify(id)}): use minúsculas, dígitos e hífens`);
  }
  return path.join(pastaDasExecucoes, id);
}
