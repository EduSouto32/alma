// Adds fields to the execution's record (promocao, ultimaFalhaDePromocao). The caller already holds the execution's lock.
import { writeRecord } from "../execution/writeRecord.mjs";
import { readRecord } from "../execution/readRecord.mjs";

export async function appendToRecord(pastaDaExecucao, fields) {
  const record = await readRecord(pastaDaExecucao);
  await writeRecord(pastaDaExecucao, { ...record, ...fields });
}
