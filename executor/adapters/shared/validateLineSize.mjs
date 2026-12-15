// O Windows limita a linha de comando a 32767 caracteres, medida depois de escapar aspas e barras: o teto vale para a linha montada.
import { AdapterPromptTooLargeError } from "./adapterErrors.mjs";
import { commandLineSize } from "./commandLineSize.mjs";

export const COMMAND_LINE_CAP = 24_000;

/** @param {string} cli @param {string[]} argumentos sem o nome do comando @throws {AdapterPromptTooLargeError} */
export function validateLineSize(cli, argumentos) {
  const tamanho = commandLineSize(argumentos);
  if (tamanho > COMMAND_LINE_CAP) throw new AdapterPromptTooLargeError(cli, tamanho, COMMAND_LINE_CAP);
}
