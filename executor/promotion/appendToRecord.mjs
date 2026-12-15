// Adds fields to the execution's record (promotion, lastPromotionFailure). The caller already holds the execution's lock.
import { writeRecord } from "../execution/writeRecord.mjs";
import { readRecord } from "../execution/readRecord.mjs";

export async function appendToRecord(executionFolder, fields) {
  const record = await readRecord(executionFolder);
  await writeRecord(executionFolder, { ...record, ...fields });
}
