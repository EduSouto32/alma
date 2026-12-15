// Chama o Gemini ou o OpenCode direto, com os mesmos adaptadores do executor: confere o pedido, separa o material e roda.
// A pasta de trabalho (registro e, no público, o clone) fica fora do projeto; o clone sai no fim e o registro fica.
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

const PAPEL_DO_MODO = Object.freeze({ leitura: "explorar", publico: "explorar", implementacao: "mecanico" });
const ADAPTADORES = Object.freeze({ gemini: runOnAgy, opencode: runOnOpencode });
const OPCOES_DA_REMOCAO = Object.freeze({ recursive: true, force: true, maxRetries: 5, retryDelay: 100 });

/** O que mudou no worktree vai no resultado e também no erro: uma falha no meio deixa trabalho pela metade. */
async function implementar({ rodar, mudados }) {
  let resposta;
  try {
    resposta = await rodar();
  } catch (erro) {
    await attachUnrequestedFiles(erro, mudados);
    throw erro;
  }
  return { ...resposta, arquivos: (await mudados()).join(", ") };
}

/**
 * @param {{
 *   ia: string, modo: string, pasta?: string, tarefa: string, sinal?: AbortSignal, pastaTemporaria?: string,
 *   adaptadores?: Record<string, Function>, clonar?: typeof clonePublicRepository,
 *   conferirWorktree?: typeof checkOwnWorktree, readStatus?: typeof readFolderStatus
 * }} pedido pasta é absoluta
 * @returns {Promise<{ status: string, resumo: string, pendente: string, registro: string, arquivos: string }>}
 *   arquivos: em implementação, o que mudou no worktree; em leitura, o que mudou sem pedido
 * @throws {CallError} recusada antes de rodar
 * @throws {import("../adapters/shared/adapterErrors.mjs").AdapterError} a IA não devolveu uma resposta que sirva
 */
export async function callAi({
  ia, modo, pasta, tarefa, sinal, pastaTemporaria = tmpdir(),
  adaptadores = ADAPTADORES, clonar = clonePublicRepository,
  conferirWorktree = checkOwnWorktree, readStatus = readFolderStatus,
}) {
  validateCall({ ia, modo, pasta });
  if (tarefa.trim() === "") throw new CallError("a tarefa está vazia");
  const segredo = secretInTask(tarefa);
  if (segredo) throw new CallError(`a tarefa parece ter um segredo (${segredo}): tire-o antes de chamar`);
  if (modo === "implementacao") await conferirWorktree(pasta);

  const trabalho = await mkdtemp(path.join(pastaTemporaria, "soul-agents-chamada-"));
  const registro = path.join(trabalho, "registro.log");
  const parte = { papel: PAPEL_DO_MODO[modo], tarefa };
  if (modo !== "publico") {
    const opcoes = { pasta, registro, sinal };
    if (modo === "implementacao") return implementar({ rodar: () => adaptadores[ia](parte, opcoes), mudados: async () => (await readStatus(pasta)).split("\0").filter(Boolean) });
    const resposta = await adaptadores[ia](parte, opcoes);
    return { ...resposta, arquivos: resposta.unrequestedFiles.join(", ") };
  }

  const material = path.join(trabalho, "material");
  try {
    if (pasta) await clonar({ pasta, destino: material });
    else await mkdir(material);
    // sem pasta o material é uma pasta vazia, que não é repositório: não há status a comparar
    const opcoes = { pasta: material, registro, sinal, perfil: PUBLIC_PROFILE, ...(pasta ? {} : { readStatus: async () => "" }) };
    const resposta = await adaptadores[ia](parte, opcoes);
    return { ...resposta, arquivos: resposta.unrequestedFiles.join(", ") };
  } finally {
    await rm(material, OPCOES_DA_REMOCAO);
  }
}
