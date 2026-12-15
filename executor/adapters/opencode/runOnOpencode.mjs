// Roda uma parte de leitura no OpenCode, no perfil privado salvo se outro for pedido: valida que o papel não escreve, isola XDG_CONFIG_HOME
// numa pasta temporária vazia apagada no fim, limpa OPENCODE_* herdadas, roda sem shell com entrada fechada,
// interpreta a resposta JSON e aponta o que mudou sem pedido.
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
// No Windows um antivírus ou indexador pode segurar a pasta por instantes: tenta de novo antes de desistir.
const OPCOES_DA_REMOCAO = Object.freeze({ recursive: true, force: true, maxRetries: 5, retryDelay: 100 });

/**
 * @param {{ papel: string, tarefa: string, pronto: string, partida?: string[], arquivos?: string[] }} parte
 * @param {{
 *   pasta: string, registro: string, prazoEmMs?: number, comando?: string, sinal?: AbortSignal,
 *   executarProcesso?: typeof runProcess, readStatus?: (pasta: string) => Promise<string>,
 *   localizar?: typeof findOpencode, ambienteBase?: NodeJS.ProcessEnv,
 *   perfil?: import("./opencodeProfiles.mjs").PerfilDoOpencode,
 * }} opcoes pasta é onde o OpenCode lê; registro fica fora dela e guarda a saída inteira
 * @returns {Promise<{ modo: "leitura", status: string, resumo: string, pendente: string, registro: string, unrequestedFiles: string[] }>}
 * @throws {OpencodeWriteRoleError | OpencodeNotFoundError | import("../shared/adapterErrors.mjs").AdapterError}
 */
export async function runOnOpencode(parte, {
  pasta, registro, prazoEmMs = READ_TIMEOUT_MS, comando, sinal,
  executarProcesso = runProcess, readStatus = readFolderStatus,
  localizar = findOpencode, ambienteBase = process.env, perfil = PRIVATE_PROFILE,
}) {
  const modo = roleMode(parte.papel);
  if (modo !== "leitura") throw new OpencodeWriteRoleError(parte.papel);
  validateRecordOutsideFolder(registro, pasta, "opencode");

  const argumentos = buildArguments({ prompt: buildOpencodePrompt(parte, perfil), perfil });
  const executavel = comando ?? localizar();
  if (!executavel) throw new OpencodeNotFoundError();

  const statusAntes = await readStatus(pasta);
  const pastaDeConfig = await mkdtemp(path.join(tmpdir(), "soul-agents-opencode-config-"));
  let saida;
  const desistencia = new AbortController();
  let fimDoStderr = "";
  const aoLerStderr = (pedaco) => {
    fimDoStderr += pedaco;
    if (fimDoStderr.includes(COTA_GRATIS_ACABOU)) desistencia.abort();
    fimDoStderr = fimDoStderr.slice(-COTA_GRATIS_ACABOU.length); // a mensagem pode chegar partida em dois pedaços
  };
  try {
    const ambiente = buildEnvironment({ pasta, pastaDeConfig, ambienteBase, perfil });
    saida = await executarProcesso({ comando: executavel, argumentos, cwd: pasta, prazoEmMs, registro, ambiente, aoLerStderr, sinal: sinal ? AbortSignal.any([sinal, desistencia.signal]) : desistencia.signal });
  } finally {
    await rm(pastaDeConfig, OPCOES_DA_REMOCAO);
  }

  // As permissões do OpenCode são só configuração (sem sandbox do sistema): o que mudou sem pedido vai no resultado e no erro.
  const mudou = async () => unrequestedFiles(statusAntes, await readStatus(pasta));
  let resposta;
  try {
    if (desistencia.signal.aborted && saida.codigo !== 0) throw new OpencodeFreeLimitError(registro);
    resposta = parseOutput(saida, { registro, prazoEmMs });
  } catch (erro) {
    await attachUnrequestedFiles(erro, mudou);
    throw erro;
  }
  return { modo, ...resposta, registro, unrequestedFiles: await mudou() };
}
