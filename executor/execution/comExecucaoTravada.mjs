// Roda um passo com a trava da execução na mão, do começo ao fim, e a solta sempre. Falha ao soltar a trava vira aviso:
// nunca troca o resultado nem o erro do passo.
import path from "node:path";
import { ErroDeExecucao } from "./erroDeExecucao.mjs";
import { travarExecucao } from "./travarExecucao.mjs";

/**
 * @template T
 * @param {string} pastaDaExecucao
 * @param {() => Promise<T>} passo
 * @param {(linha: string) => void} [avisar]
 * @returns {Promise<T>}
 * @throws {import("./erroDeExecucao.mjs").ErroDeExecucao} a pasta da execução não existe, ou outro processo vivo tem a trava
 */
export async function comExecucaoTravada(pastaDaExecucao, passo, avisar = () => {}) {
  let trava;
  try {
    trava = await travarExecucao(pastaDaExecucao);
  } catch (erro) {
    if (erro.code !== "ENOENT") throw erro;
    throw new ErroDeExecucao(`a execução ${path.basename(pastaDaExecucao)} não existe em ${path.dirname(pastaDaExecucao)}`, { cause: erro });
  }
  try {
    return await passo();
  } finally {
    try {
      await trava.liberar();
    } catch (erro) {
      avisar(`Aviso: não deu para soltar a trava da execução em ${pastaDaExecucao} (${erro.message}); apague execucao.trava à mão se nenhuma execução estiver rodando.`);
    }
  }
}
