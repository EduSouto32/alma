// Windows limits the command line to 32767 characters, measured after escaping quotes and backslashes: the cap applies to the assembled line.
import { AdapterPromptTooLargeError } from "./adapterErrors.mjs";
import { commandLineSize } from "./commandLineSize.mjs";

export const COMMAND_LINE_CAP = 24_000;

/** @param {string} cli @param {string[]} args without the command name @throws {AdapterPromptTooLargeError} */
export function validateLineSize(cli, args) {
  const size = commandLineSize(args);
  if (size > COMMAND_LINE_CAP) throw new AdapterPromptTooLargeError(cli, size, COMMAND_LINE_CAP);
}
