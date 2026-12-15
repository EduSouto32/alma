// Runs a plan part on Gemini through agy: builds the prompt and the arguments, runs, reads the output and, in read mode, points out what changed without being asked.
// The log (and the schema next to it) is unique per part and per attempt: whoever calls gives a new path on each run,
// because the previous log is overwritten. It stays OUTSIDE the part's folder, where Gemini reads, writes and the diff sees it.
import { writeFile } from "node:fs/promises";
import { PINNED_NOTICE } from "./pinnedNotice.mjs";
import { attachUnrequestedFiles } from "../shared/attachUnrequestedFiles.mjs";
import { unrequestedFiles } from "../shared/unrequestedFiles.mjs";
import { RESPONSE_SCHEMA } from "../shared/responseSchema.mjs";
import { parseOutput } from "./parseOutput.mjs";
import { readFolderStatus } from "../shared/readFolderStatus.mjs";
import { buildArguments } from "./buildArguments.mjs";
import { buildPrompt } from "../shared/buildPrompt.mjs";
import { roleMode } from "../shared/roleMode.mjs";
import { WRITE_TIMEOUT_MS, READ_TIMEOUT_MS } from "../shared/timeouts.mjs";
import { runProcess } from "../shared/runProcess.mjs";
import { validateRecordOutsideFolder } from "../shared/validateRecordOutsideFolder.mjs";

/**
 * @param {{ papel: string, tarefa: string, pronto: string, partida?: string[], arquivos?: string[] }} part
 * @param {{
 *   pasta: string, registro: string, prazoEmMs?: number, comando?: string, sinal?: AbortSignal,
 *   executarProcesso?: typeof runProcess, readStatus?: (pasta: string) => Promise<string>
 * }} options pasta is where Gemini works; registro is the file with the full output (the schema goes next to it, in <registro>.esquema.json)
 * @returns {Promise<{ modo: string, status: string, resumo: string, pendente: string, registro: string, unrequestedFiles: string[] }>}
 * @throws {AdapterTimeoutError | AdapterOutputError | AdapterResponseError}
 */
export async function runOnAgy(part, {
  pasta, registro, prazoEmMs, comando = "agy", sinal,
  executarProcesso = runProcess, readStatus = readFolderStatus,
}) {
  const modo = roleMode(part.papel);
  const deadline = prazoEmMs ?? (modo === "leitura" ? READ_TIMEOUT_MS : WRITE_TIMEOUT_MS);
  validateRecordOutsideFolder(registro, pasta, "agy");
  const arquivoDoEsquema = `${registro}.esquema.json`;
  await writeFile(arquivoDoEsquema, JSON.stringify(RESPONSE_SCHEMA));

  const args = buildArguments({ prompt: buildPrompt(part, modo, PINNED_NOTICE), modo, arquivoDoEsquema });
  const statusBefore = modo === "leitura" ? await readStatus(pasta) : null;

  const output = await executarProcesso({ comando, argumentos: args, cwd: pasta, prazoEmMs: deadline, registro, sinal });

  // In read mode the --mode plan does not prevent writes: what changed without being asked goes in the result and also in the error, if agy failed.
  const changed = async () => (modo === "leitura" ? unrequestedFiles(statusBefore, await readStatus(pasta)) : []);
  let response;
  try {
    response = parseOutput(output, { registro, prazoEmMs: deadline });
  } catch (error) {
    await attachUnrequestedFiles(error, changed);
    throw error;
  }
  return { modo, ...response, registro, unrequestedFiles: await changed() };
}
