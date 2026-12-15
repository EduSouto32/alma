// Calls Gemini or OpenCode directly, with the same adapters as the executor: checks the request, separates the material and runs.
// The working folder (the record and, for public, the clone) lives outside the project; the clone is removed at the end and the record stays.
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { runOnAgy } from "../adapters/agy/runOnAgy.mjs";
import { PUBLIC_PROFILE } from "../adapters/opencode/opencodeProfiles.mjs";
import { runOnOpencode } from "../adapters/opencode/runOnOpencode.mjs";
import { attachUnrequestedFiles } from "../adapters/shared/attachUnrequestedFiles.mjs";
import { readFolderStatus } from "../adapters/shared/readFolderStatus.mjs";
import { clonePublicRepository } from "./clonePublicRepository.mjs";
import { checkOwnWorktree } from "./checkOwnWorktree.mjs";
import { CallError } from "./callError.mjs";
import { secretInTask } from "./secretInTask.mjs";
import { validateCall } from "./validateCall.mjs";

const ROLE_BY_MODE = Object.freeze({ leitura: "explorar", publico: "explorar", implementacao: "mecanico" });
const ADAPTERS = Object.freeze({ gemini: runOnAgy, opencode: runOnOpencode });
const REMOVAL_OPTIONS = Object.freeze({ recursive: true, force: true, maxRetries: 5, retryDelay: 100 });

/** What changed in the worktree goes in the result and in the error too: a failure in the middle leaves half-done work. */
async function implement({ rodar, mudados }) {
  let response;
  try {
    response = await rodar();
  } catch (error) {
    await attachUnrequestedFiles(error, mudados);
    throw error;
  }
  return { ...response, arquivos: (await mudados()).join(", ") };
}

/**
 * @param {{
 *   ia: string, modo: string, pasta?: string, tarefa: string, sinal?: AbortSignal, pastaTemporaria?: string,
 *   adaptadores?: Record<string, Function>, clonar?: typeof clonePublicRepository,
 *   conferirWorktree?: typeof checkOwnWorktree, readStatus?: typeof readFolderStatus
 * }} request pasta is absolute
 * @returns {Promise<{ status: string, resumo: string, pendente: string, registro: string, arquivos: string }>}
 *   arquivos: in implementation, what changed in the worktree; in reading, what changed without being asked
 * @throws {CallError} refused before running
 * @throws {import("../adapters/shared/adapterErrors.mjs").AdapterError} the AI did not return a usable response
 */
export async function callAi({
  ia, modo, pasta, tarefa, sinal, pastaTemporaria = tmpdir(),
  adaptadores = ADAPTERS, clonar = clonePublicRepository,
  conferirWorktree = checkOwnWorktree, readStatus = readFolderStatus,
}) {
  validateCall({ ia, modo, pasta });
  if (tarefa.trim() === "") throw new CallError("the task is empty");
  const secret = secretInTask(tarefa);
  if (secret) throw new CallError(`the task looks like it contains a secret (${secret}): remove it before calling`);
  if (modo === "implementacao") await conferirWorktree(pasta);

  const workDir = await mkdtemp(path.join(pastaTemporaria, "soul-agents-chamada-"));
  const registro = path.join(workDir, "registro.log");
  const part = { papel: ROLE_BY_MODE[modo], tarefa };
  if (modo !== "publico") {
    const options = { pasta, registro, sinal };
    if (modo === "implementacao") return implement({ rodar: () => adaptadores[ia](part, options), mudados: async () => (await readStatus(pasta)).split("\0").filter(Boolean) });
    const response = await adaptadores[ia](part, options);
    return { ...response, arquivos: response.unrequestedFiles.join(", ") };
  }

  const material = path.join(workDir, "material");
  try {
    if (pasta) await clonar({ pasta, destino: material });
    else await mkdir(material);
    // without a folder the material is an empty folder, which is not a repository: there is no status to compare
    const options = { pasta: material, registro, sinal, perfil: PUBLIC_PROFILE, ...(pasta ? {} : { readStatus: async () => "" }) };
    const response = await adaptadores[ia](part, options);
    return { ...response, arquivos: response.unrequestedFiles.join(", ") };
  } finally {
    await rm(material, REMOVAL_OPTIONS);
  }
}
