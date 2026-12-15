// Runs a read-mode part on OpenCode, in the private profile unless another is asked: checks that the role does not write, isolates XDG_CONFIG_HOME
// in an empty temporary folder deleted at the end, clears inherited OPENCODE_* variables, runs without a shell with stdin closed,
// reads the JSON response and points out what changed without being asked.
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { attachUnrequestedFiles } from "../shared/attachUnrequestedFiles.mjs";
import { unrequestedFiles } from "../shared/unrequestedFiles.mjs";
import { readFolderStatus } from "../shared/readFolderStatus.mjs";
import { roleMode } from "../shared/roleMode.mjs";
import { runProcess } from "../shared/runProcess.mjs";
import { validateRecordOutsideFolder } from "../shared/validateRecordOutsideFolder.mjs";
import { OpencodeFreeLimitError, OpencodeNotFoundError, OpencodeWriteRoleError } from "./opencodeErrors.mjs";
import { parseOutput } from "./parseOutput.mjs";
import { findOpencode } from "./findOpencode.mjs";
import { buildEnvironment } from "./buildEnvironment.mjs";
import { buildArguments } from "./buildArguments.mjs";
import { buildOpencodePrompt } from "./buildOpencodePrompt.mjs";
import { PRIVATE_PROFILE } from "./opencodeProfiles.mjs";
import { READ_TIMEOUT_MS } from "../shared/timeouts.mjs";

const COTA_GRATIS_ACABOU = "Free usage limit reached";
// On Windows an antivirus or indexer may hold the folder for a moment: it tries again before giving up.
const REMOVAL_OPTIONS = Object.freeze({ recursive: true, force: true, maxRetries: 5, retryDelay: 100 });

/**
 * @param {{ papel: string, tarefa: string, pronto: string, partida?: string[], arquivos?: string[] }} part
 * @param {{
 *   pasta: string, registro: string, prazoEmMs?: number, comando?: string, sinal?: AbortSignal,
 *   executarProcesso?: typeof runProcess, readStatus?: (pasta: string) => Promise<string>,
 *   localizar?: typeof findOpencode, ambienteBase?: NodeJS.ProcessEnv,
 *   perfil?: import("./opencodeProfiles.mjs").PerfilDoOpencode,
 * }} options pasta is where OpenCode reads; registro stays outside it and keeps the full output
 * @returns {Promise<{ modo: "leitura", status: string, resumo: string, pendente: string, registro: string, unrequestedFiles: string[] }>}
 * @throws {OpencodeWriteRoleError | OpencodeNotFoundError | import("../shared/adapterErrors.mjs").AdapterError}
 */
export async function runOnOpencode(part, {
  pasta, registro, prazoEmMs = READ_TIMEOUT_MS, comando, sinal,
  executarProcesso = runProcess, readStatus = readFolderStatus,
  localizar = findOpencode, ambienteBase = process.env, perfil = PRIVATE_PROFILE,
}) {
  const modo = roleMode(part.papel);
  if (modo !== "leitura") throw new OpencodeWriteRoleError(part.papel);
  validateRecordOutsideFolder(registro, pasta, "opencode");

  const args = buildArguments({ prompt: buildOpencodePrompt(part, perfil), perfil });
  const executable = comando ?? localizar();
  if (!executable) throw new OpencodeNotFoundError();

  const statusBefore = await readStatus(pasta);
  const pastaDeConfig = await mkdtemp(path.join(tmpdir(), "soul-agents-opencode-config-"));
  let output;
  const giveUp = new AbortController();
  let stderrTail = "";
  const aoLerStderr = (chunk) => {
    stderrTail += chunk;
    if (stderrTail.includes(COTA_GRATIS_ACABOU)) giveUp.abort();
    stderrTail = stderrTail.slice(-COTA_GRATIS_ACABOU.length); // the message can arrive split across two chunks
  };
  try {
    const environment = buildEnvironment({ pasta, pastaDeConfig, ambienteBase, perfil });
    output = await executarProcesso({ comando: executable, argumentos: args, cwd: pasta, prazoEmMs, registro, ambiente: environment, aoLerStderr, sinal: sinal ? AbortSignal.any([sinal, giveUp.signal]) : giveUp.signal });
  } finally {
    await rm(pastaDeConfig, REMOVAL_OPTIONS);
  }

  // OpenCode's permissions are configuration only (no system sandbox): what changed without being asked goes in the result and in the error.
  const changed = async () => unrequestedFiles(statusBefore, await readStatus(pasta));
  let response;
  try {
    if (giveUp.signal.aborted && output.codigo !== 0) throw new OpencodeFreeLimitError(registro);
    response = parseOutput(output, { registro, prazoEmMs });
  } catch (error) {
    await attachUnrequestedFiles(error, changed);
    throw error;
  }
  return { modo, ...response, registro, unrequestedFiles: await changed() };
}
