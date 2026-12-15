// Roda uma parte do plano no Gemini pelo agy: monta o prompt e os argumentos, roda, interpreta e, em leitura, aponta o que mudou sem pedido.
// O registro (e o esquema ao lado dele) é único por parte e por tentativa: quem chama dá um caminho novo a cada execução,
// porque o registro anterior é sobrescrito. Ele fica FORA da pasta da parte, onde o Gemini lê, escreve e o diff enxerga.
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
 * @param {{ papel: string, tarefa: string, pronto: string, partida?: string[], arquivos?: string[] }} parte
 * @param {{
 *   pasta: string, registro: string, prazoEmMs?: number, comando?: string, sinal?: AbortSignal,
 *   executarProcesso?: typeof runProcess, readStatus?: (pasta: string) => Promise<string>
 * }} opcoes pasta é onde o Gemini trabalha; registro é o arquivo da saída inteira (o esquema vai ao lado, em <registro>.esquema.json)
 * @returns {Promise<{ modo: string, status: string, resumo: string, pendente: string, registro: string, unrequestedFiles: string[] }>}
 * @throws {AdapterTimeoutError | AdapterOutputError | AdapterResponseError}
 */
export async function runOnAgy(parte, {
  pasta, registro, prazoEmMs, comando = "agy", sinal,
  executarProcesso = runProcess, readStatus = readFolderStatus,
}) {
  const modo = roleMode(parte.papel);
  const prazo = prazoEmMs ?? (modo === "leitura" ? READ_TIMEOUT_MS : WRITE_TIMEOUT_MS);
  validateRecordOutsideFolder(registro, pasta, "agy");
  const arquivoDoEsquema = `${registro}.esquema.json`;
  await writeFile(arquivoDoEsquema, JSON.stringify(RESPONSE_SCHEMA));

  const argumentos = buildArguments({ prompt: buildPrompt(parte, modo, PINNED_NOTICE), modo, arquivoDoEsquema });
  const statusAntes = modo === "leitura" ? await readStatus(pasta) : null;

  const saida = await executarProcesso({ comando, argumentos, cwd: pasta, prazoEmMs: prazo, registro, sinal });

  // Em leitura o --mode plan não impede escrita: o que mudou sem pedido vai no resultado e também no erro, se o agy falhou.
  const mudou = async () => (modo === "leitura" ? unrequestedFiles(statusAntes, await readStatus(pasta)) : []);
  let resposta;
  try {
    resposta = parseOutput(saida, { registro, prazoEmMs: prazo });
  } catch (erro) {
    await attachUnrequestedFiles(erro, mudou);
    throw erro;
  }
  return { modo, ...resposta, registro, unrequestedFiles: await mudou() };
}
