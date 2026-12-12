// Acrescenta campos ao registro da execução (promocao, ultimaFalhaDePromocao). Quem chama já tem a trava da execução.
import { gravarRegistro } from "../execucao/gravarRegistro.mjs";
import { lerRegistro } from "../execucao/lerRegistro.mjs";

export async function acrescentarAoRegistro(pastaDaExecucao, campos) {
  const registro = await lerRegistro(pastaDaExecucao);
  await gravarRegistro(pastaDaExecucao, { ...registro, ...campos });
}
