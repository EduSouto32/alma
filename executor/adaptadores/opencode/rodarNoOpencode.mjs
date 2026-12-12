// Roda uma parte de leitura no OpenCode em modo privado: valida que o papel não escreve, isola XDG_CONFIG_HOME
// numa pasta temporária vazia apagada no fim, limpa OPENCODE_* herdadas, roda sem shell com entrada fechada,
// interpreta a resposta JSON e aponta o que mudou sem pedido.
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { anexarArquivosSemPedido } from "../comum/anexarArquivosSemPedido.mjs";
import { arquivosSemPedido } from "../comum/arquivosSemPedido.mjs";
import { lerStatusDaPasta } from "../comum/lerStatusDaPasta.mjs";
import { modoDoPapel } from "../comum/modoDoPapel.mjs";
import { rodarProcesso } from "../comum/rodarProcesso.mjs";
import { validarRegistroForaDaPasta } from "../comum/validarRegistroForaDaPasta.mjs";
import { ErroDeOpencodeNaoEncontrado, ErroDePapelDeEscritaDoOpencode } from "./errosDoOpencode.mjs";
import { interpretarSaida } from "./interpretarSaida.mjs";
import { localizarOpencode } from "./localizarOpencode.mjs";
import { montarAmbiente } from "./montarAmbiente.mjs";
import { montarArgumentos } from "./montarArgumentos.mjs";
import { montarPromptDoOpencode } from "./montarPromptDoOpencode.mjs";

export const PRAZO_PADRAO_EM_MS = 600_000;
// No Windows um antivírus ou indexador pode segurar a pasta por instantes: tenta de novo antes de desistir.
const OPCOES_DA_REMOCAO = Object.freeze({ recursive: true, force: true, maxRetries: 5, retryDelay: 100 });

/**
 * @param {{ papel: string, tarefa: string, pronto: string, partida?: string[], arquivos?: string[] }} parte
 * @param {{
 *   pasta: string, registro: string, prazoEmMs?: number, comando?: string, sinal?: AbortSignal,
 *   executarProcesso?: typeof rodarProcesso, lerStatus?: (pasta: string) => Promise<string>,
 *   localizar?: typeof localizarOpencode, ambienteBase?: NodeJS.ProcessEnv,
 * }} opcoes pasta é onde o OpenCode lê; registro fica fora dela e guarda a saída inteira
 * @returns {Promise<{ modo: "leitura", status: string, resumo: string, pendente: string, registro: string, arquivosSemPedido: string[] }>}
 * @throws {ErroDePapelDeEscritaDoOpencode | ErroDeOpencodeNaoEncontrado | import("../comum/errosDoAdaptador.mjs").ErroDoAdaptador}
 */
export async function rodarNoOpencode(parte, {
  pasta, registro, prazoEmMs = PRAZO_PADRAO_EM_MS, comando, sinal,
  executarProcesso = rodarProcesso, lerStatus = lerStatusDaPasta,
  localizar = localizarOpencode, ambienteBase = process.env,
}) {
  const modo = modoDoPapel(parte.papel);
  if (modo !== "leitura") throw new ErroDePapelDeEscritaDoOpencode(parte.papel);
  validarRegistroForaDaPasta(registro, pasta, "opencode");

  const argumentos = montarArgumentos({ prompt: montarPromptDoOpencode(parte) });
  const executavel = comando ?? localizar();
  if (!executavel) throw new ErroDeOpencodeNaoEncontrado();

  const statusAntes = await lerStatus(pasta);
  const pastaDeConfig = await mkdtemp(path.join(tmpdir(), "alma-opencode-config-"));
  let saida;
  try {
    const ambiente = montarAmbiente({ pastaDeConfig, ambienteBase });
    saida = await executarProcesso({ comando: executavel, argumentos, cwd: pasta, prazoEmMs, registro, ambiente, sinal });
  } finally {
    await rm(pastaDeConfig, OPCOES_DA_REMOCAO);
  }

  // As permissões do OpenCode são só configuração (sem sandbox do sistema): o que mudou sem pedido vai no resultado e no erro.
  const mudou = async () => arquivosSemPedido(statusAntes, await lerStatus(pasta));
  let resposta;
  try {
    resposta = interpretarSaida(saida, { registro, prazoEmMs });
  } catch (erro) {
    await anexarArquivosSemPedido(erro, mudou);
    throw erro;
  }
  return { modo, ...resposta, registro, arquivosSemPedido: await mudou() };
}
