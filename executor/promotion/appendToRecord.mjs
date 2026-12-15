// Acrescenta campos ao registro da execução (promocao, ultimaFalhaDePromocao). Quem chama já tem a trava da execução.
import { writeRecord } from "../execution/writeRecord.mjs";
import { readRecord } from "../execution/readRecord.mjs";

export async function appendToRecord(pastaDaExecucao, campos) {
  const registro = await readRecord(pastaDaExecucao);
  await writeRecord(pastaDaExecucao, { ...registro, ...campos });
}
