// O Windows limita a linha de comando a 32767 caracteres, medida depois de escapar aspas e barras: o teto vale para a linha montada.
import { ErroDePromptGrandeDemaisDoAdaptador } from "./errosDoAdaptador.mjs";
import { tamanhoDaLinhaDeComando } from "./tamanhoDaLinhaDeComando.mjs";

export const TETO_DA_LINHA_DE_COMANDO = 24_000;

/** @param {string} cli @param {string[]} argumentos sem o nome do comando @throws {ErroDePromptGrandeDemaisDoAdaptador} */
export function validarTamanhoDaLinha(cli, argumentos) {
  const tamanho = tamanhoDaLinhaDeComando(argumentos);
  if (tamanho > TETO_DA_LINHA_DE_COMANDO) throw new ErroDePromptGrandeDemaisDoAdaptador(cli, tamanho, TETO_DA_LINHA_DE_COMANDO);
}
