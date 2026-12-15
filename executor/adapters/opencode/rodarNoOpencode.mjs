// Roda uma parte de leitura no OpenCode, no perfil privado salvo se outro for pedido: valida que o papel não escreve, isola XDG_CONFIG_HOME
// numa pasta temporária vazia apagada no fim, limpa OPENCODE_* herdadas, roda sem shell com entrada fechada,
// interpreta a resposta JSON e aponta o que mudou sem pedido.
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { anexarArquivosSemPedido } from "../shared/anexarArquivosSemPedido.mjs";
import { arquivosSemPedido } from "../shared/arquivosSemPedido.mjs";
import { lerStatusDaPasta } from "../shared/lerStatusDaPasta.mjs";
import { modoDoPapel } from "../shared/modoDoPapel.mjs";
import { rodarProcesso } from "../shared/rodarProcesso.mjs";
import { validarRegistroForaDaPasta } from "../shared/validarRegistroForaDaPasta.mjs";
import { ErroDeLimiteGratisDoOpencode, ErroDeOpencodeNaoEncontrado, ErroDePapelDeEscritaDoOpencode } from "./errosDoOpencode.mjs";
import { interpretarSaida } from "./interpretarSaida.mjs";
import { localizarOpencode } from "./localizarOpencode.mjs";
import { montarAmbiente } from "./montarAmbiente.mjs";
import { montarArgumentos } from "./montarArgumentos.mjs";
import { montarPromptDoOpencode } from "./montarPromptDoOpencode.mjs";
import { PERFIL_PRIVADO } from "./perfisDoOpencode.mjs";
import { PRAZO_DE_LEITURA_EM_MS } from "../shared/prazos.mjs";

const COTA_GRATIS_ACABOU = "Free usage limit reached";
// No Windows um antivírus ou indexador pode segurar a pasta por instantes: tenta de novo antes de desistir.
const OPCOES_DA_REMOCAO = Object.freeze({ recursive: true, force: true, maxRetries: 5, retryDelay: 100 });

/**
 * @param {{ papel: string, tarefa: string, pronto: string, partida?: string[], arquivos?: string[] }} parte
 * @param {{
 *   pasta: string, registro: string, prazoEmMs?: number, comando?: string, sinal?: AbortSignal,
 *   executarProcesso?: typeof rodarProcesso, lerStatus?: (pasta: string) => Promise<string>,
 *   localizar?: typeof localizarOpencode, ambienteBase?: NodeJS.ProcessEnv,
 *   perfil?: import("./perfisDoOpencode.mjs").PerfilDoOpencode,
 * }} opcoes pasta é onde o OpenCode lê; registro fica fora dela e guarda a saída inteira
 * @returns {Promise<{ modo: "leitura", status: string, resumo: string, pendente: string, registro: string, arquivosSemPedido: string[] }>}
 * @throws {ErroDePapelDeEscritaDoOpencode | ErroDeOpencodeNaoEncontrado | import("../shared/errosDoAdaptador.mjs").ErroDoAdaptador}
 */
export async function rodarNoOpencode(parte, {
  pasta, registro, prazoEmMs = PRAZO_DE_LEITURA_EM_MS, comando, sinal,
  executarProcesso = rodarProcesso, lerStatus = lerStatusDaPasta,
  localizar = localizarOpencode, ambienteBase = process.env, perfil = PERFIL_PRIVADO,
}) {
  const modo = modoDoPapel(parte.papel);
  if (modo !== "leitura") throw new ErroDePapelDeEscritaDoOpencode(parte.papel);
  validarRegistroForaDaPasta(registro, pasta, "opencode");

  const argumentos = montarArgumentos({ prompt: montarPromptDoOpencode(parte, perfil), perfil });
  const executavel = comando ?? localizar();
  if (!executavel) throw new ErroDeOpencodeNaoEncontrado();

  const statusAntes = await lerStatus(pasta);
  const pastaDeConfig = await mkdtemp(path.join(tmpdir(), "alma-opencode-config-"));
  let saida;
  const desistencia = new AbortController();
  let fimDoStderr = "";
  const aoLerStderr = (pedaco) => {
    fimDoStderr += pedaco;
    if (fimDoStderr.includes(COTA_GRATIS_ACABOU)) desistencia.abort();
    fimDoStderr = fimDoStderr.slice(-COTA_GRATIS_ACABOU.length); // a mensagem pode chegar partida em dois pedaços
  };
  try {
    const ambiente = montarAmbiente({ pasta, pastaDeConfig, ambienteBase, perfil });
    saida = await executarProcesso({ comando: executavel, argumentos, cwd: pasta, prazoEmMs, registro, ambiente, aoLerStderr, sinal: sinal ? AbortSignal.any([sinal, desistencia.signal]) : desistencia.signal });
  } finally {
    await rm(pastaDeConfig, OPCOES_DA_REMOCAO);
  }

  // As permissões do OpenCode são só configuração (sem sandbox do sistema): o que mudou sem pedido vai no resultado e no erro.
  const mudou = async () => arquivosSemPedido(statusAntes, await lerStatus(pasta));
  let resposta;
  try {
    if (desistencia.signal.aborted && saida.codigo !== 0) throw new ErroDeLimiteGratisDoOpencode(registro);
    resposta = interpretarSaida(saida, { registro, prazoEmMs });
  } catch (erro) {
    await anexarArquivosSemPedido(erro, mudou);
    throw erro;
  }
  return { modo, ...resposta, registro, arquivosSemPedido: await mudou() };
}
