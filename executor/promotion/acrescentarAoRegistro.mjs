// Acrescenta campos ao registro da execução (promocao, ultimaFalhaDePromocao). Quem chama já tem a trava da execução.
import { gravarRegistro } from "../execution/gravarRegistro.mjs";
import { lerRegistro } from "../execution/lerRegistro.mjs";

export async function acrescentarAoRegistro(pastaDaExecucao, campos) {
  const registro = await lerRegistro(pastaDaExecucao);
  await gravarRegistro(pastaDaExecucao, { ...registro, ...campos });
}
