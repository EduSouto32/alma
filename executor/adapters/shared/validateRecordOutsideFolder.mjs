// The record and the schema next to it (same folder) must not be inside the part's folder. Pure function, does not follow symbolic links.
import path from "node:path";
import { AdapterRecordInsideFolderError } from "./adapterErrors.mjs";

/** @param {string} cli CLI name, for the error text
 * @throws {AdapterRecordInsideFolderError} */
export function validateRecordOutsideFolder(record, folder, cli) {
  const relative = path.relative(path.resolve(folder), path.resolve(record));
  const outside = relative === ".." || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative);
  if (!outside) throw new AdapterRecordInsideFolderError(cli, record, folder);
}
