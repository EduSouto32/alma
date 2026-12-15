// Roda uma parte do plano no Gemini pelo agy: monta o prompt e os argumentos, roda, interpreta e, em leitura, aponta o que mudou sem pedido.
// O registro (e o esquema ao lado dele) é único por parte e por tentativa: quem chama dá um caminho novo a cada execução,
// porque o registro anterior é sobrescrito. Ele fica FORA da pasta da parte, onde o Gemini lê, escreve e o diff enxerga.
import { writeFile } from "node:fs/promises";
import { AVISO_FIXO } from "./avisoFixo.mjs";
import { anexarArquivosSemPedido } from "../shared/anexarArquivosSemPedido.mjs";
import { arquivosSemPedido } from "../shared/arquivosSemPedido.mjs";
import { ESQUEMA_DA_RESPOSTA } from "../shared/esquemaDaResposta.mjs";
import { interpretarSaida } from "./interpretarSaida.mjs";
import { lerStatusDaPasta } from "../shared/lerStatusDaPasta.mjs";
import { montarArgumentos } from "./montarArgumentos.mjs";
import { montarPrompt } from "../shared/montarPrompt.mjs";
import { modoDoPapel } from "../shared/modoDoPapel.mjs";
import { PRAZO_DE_ESCRITA_EM_MS, PRAZO_DE_LEITURA_EM_MS } from "../shared/prazos.mjs";
import { rodarProcesso } from "../shared/rodarProcesso.mjs";
import { validarRegistroForaDaPasta } from "../shared/validarRegistroForaDaPasta.mjs";

/**
 * @param {{ papel: string, tarefa: string, pronto: string, partida?: string[], arquivos?: string[] }} parte
 * @param {{
 *   pasta: string, registro: string, prazoEmMs?: number, comando?: string, sinal?: AbortSignal,
 *   executarProcesso?: typeof rodarProcesso, lerStatus?: (pasta: string) => Promise<string>
 * }} opcoes pasta é onde o Gemini trabalha; registro é o arquivo da saída inteira (o esquema vai ao lado, em <registro>.esquema.json)
 * @returns {Promise<{ modo: string, status: string, resumo: string, pendente: string, registro: string, arquivosSemPedido: string[] }>}
 * @throws {ErroDePrazoDoAdaptador | ErroDeSaidaDoAdaptador | ErroDeRespostaDoAdaptador}
 */
export async function rodarNoAgy(parte, {
  pasta, registro, prazoEmMs, comando = "agy", sinal,
  executarProcesso = rodarProcesso, lerStatus = lerStatusDaPasta,
}) {
  const modo = modoDoPapel(parte.papel);
  const prazo = prazoEmMs ?? (modo === "leitura" ? PRAZO_DE_LEITURA_EM_MS : PRAZO_DE_ESCRITA_EM_MS);
  validarRegistroForaDaPasta(registro, pasta, "agy");
  const arquivoDoEsquema = `${registro}.esquema.json`;
  await writeFile(arquivoDoEsquema, JSON.stringify(ESQUEMA_DA_RESPOSTA));

  const argumentos = montarArgumentos({ prompt: montarPrompt(parte, modo, AVISO_FIXO), modo, arquivoDoEsquema });
  const statusAntes = modo === "leitura" ? await lerStatus(pasta) : null;

  const saida = await executarProcesso({ comando, argumentos, cwd: pasta, prazoEmMs: prazo, registro, sinal });

  // Em leitura o --mode plan não impede escrita: o que mudou sem pedido vai no resultado e também no erro, se o agy falhou.
  const mudou = async () => (modo === "leitura" ? arquivosSemPedido(statusAntes, await lerStatus(pasta)) : []);
  let resposta;
  try {
    resposta = interpretarSaida(saida, { registro, prazoEmMs: prazo });
  } catch (erro) {
    await anexarArquivosSemPedido(erro, mudou);
    throw erro;
  }
  return { modo, ...resposta, registro, arquivosSemPedido: await mudou() };
}
