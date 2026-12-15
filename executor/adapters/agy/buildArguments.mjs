// Builds the agy argument list (no shell). Always --sandbox; never --mode auto. Pure function.
// The terminal is released (--dangerously-skip-permissions) because without it agy cannot list or search, and a permission list does not work without
// interaction; --sandbox is what keeps it inside the folder (owner's decision, 2026-12-12).
// agy only accepts the prompt as an argument (-p; through stdin only in stream-json mode). Windows limits the command line
// to 32767 characters, measured after escaping quotes and backslashes, so the cap applies to the assembled line, not to the prompt.
import { validateLineSize } from "../shared/validateLineSize.mjs";
import { AGY_MODEL } from "./agyModels.mjs";
import { AGY_MODE } from "./agyModes.mjs";

/** @param {{ prompt: string, modo: "leitura" | "implementacao", arquivoDoEsquema: string }} input @returns {string[]} */
export function buildArguments({ prompt, modo, arquivoDoEsquema }) {
  if (!Object.hasOwn(AGY_MODE, modo)) throw new Error(`unknown mode: ${modo}`);
  const args = [
    "-p", prompt,
    "--model", AGY_MODEL[modo],
    "--mode", AGY_MODE[modo],
    "--sandbox",
    "--dangerously-skip-permissions",
    "--output-format", "json",
    "--json-schema", arquivoDoEsquema,
  ];
  validateLineSize("agy", args);
  return args;
}
