// Writes the execution's record to <folder>/execution.json atomically.
import { writeJsonAtomic } from "./writeJsonAtomic.mjs";
import { RECORD_FILE } from "./executionRecord.mjs";

/**
 * @param {string} folder
 * @param {import("./executionRecord.mjs").ExecutionRecord} record
 * @param {import("./writeJsonAtomic.mjs").FsOperations} [fs]
 * @returns {Promise<string>} final path written
 */
export const writeRecord = (folder, record, fs) => writeJsonAtomic(folder, RECORD_FILE, "record", record, fs);
