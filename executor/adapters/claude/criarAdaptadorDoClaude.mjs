// O adaptador do Claude para uma parte do plano: mesma assinatura e mesmo retorno de rodarNoAgy, para o executor
// trocar um pelo outro. Monta o prompt, roda o agente pelo claude, valida a resposta contra o esquema da parte e,
// em leitura, aponta o que mudou sem pedido (o modo "default" com Bash só do check já limita, mas a conferência fica).
import { ferramentasDoClaude } from "../../agents/paraClaude.mjs";
import { anexarArquivosSemPedido } from "../shared/anexarArquivosSemPedido.mjs";
import { arquivosSemPedido } from "../shared/arquivosSemPedido.mjs";
import { ErroDeRespostaDoAdaptador } from "../shared/errosDoAdaptador.mjs";
import { ESQUEMA_DA_RESPOSTA, motivoDaRespostaInvalida } from "../shared/esquemaDaResposta.mjs";
import { lerStatusDaPasta } from "../shared/lerStatusDaPasta.mjs";
import { modoDoPapel } from "../shared/modoDoPapel.mjs";
import { montarPrompt } from "../shared/montarPrompt.mjs";
import { montarAvisoDoClaude } from "./avisoDoClaude.mjs";
import { montarRegrasDePermissao } from "./montarRegrasDePermissao.mjs";
import { PRAZO_DE_ESCRITA_EM_MS, PRAZO_DE_LEITURA_EM_MS } from "../shared/prazos.mjs";
import { rodarClaudeComEsquema } from "./rodarClaudeComEsquema.mjs";

/**
 * @param {{ agente: import("../../agents/validarAgente.mjs").Agente, check?: string, caminhoDoPadrao: string }} configuracao
 * @throws {import("./errosDoClaude.mjs").ErroDeCheckInvalidoDoClaude} se o agente tem terminal e o check não serve como regra
 *   agente que roda as partes; check é o comando exato que ele pode rodar (se tem terminal); caminhoDoPadrao é o CLAUDE.md da alma
 * @returns {(
 *   parte: { papel: string, tarefa: string, pronto: string, partida?: string[], arquivos?: string[] },
 *   opcoes: { pasta: string, registro: string, prazoEmMs?: number, comando?: string, sinal?: AbortSignal,
 *             executarProcesso?: Function, lerStatus?: (pasta: string) => Promise<string> },
 * ) => Promise<{ modo: string, status: string, resumo: string, pendente: string, registro: string, arquivosSemPedido: string[] }>}
 */
export function criarAdaptadorDoClaude({ agente, check, caminhoDoPadrao }) {
  montarRegrasDePermissao({ ferramentas: ferramentasDoClaude(agente), check }); // check inválido falha já aqui, não na primeira parte
  const temTerminal = agente.ferramentas.includes("terminal");
  const aviso = montarAvisoDoClaude({ temTerminal, check });

  return async function rodarNoClaude(parte, {
    pasta, registro, prazoEmMs, comando, sinal, executarProcesso, lerStatus = lerStatusDaPasta,
  }) {
    const modo = modoDoPapel(parte.papel);
    const prazo = prazoEmMs ?? (modo === "leitura" ? PRAZO_DE_LEITURA_EM_MS : PRAZO_DE_ESCRITA_EM_MS);
    const statusAntes = modo === "leitura" ? await lerStatus(pasta) : null;
    const mudou = async () => (modo === "leitura" ? arquivosSemPedido(statusAntes, await lerStatus(pasta)) : []);

    let resposta;
    try {
      const { structuredOutput } = await rodarClaudeComEsquema(
        { agente, prompt: montarPrompt(parte, modo, aviso), esquema: ESQUEMA_DA_RESPOSTA, check, caminhoDoPadrao },
        { pasta, registro, prazoEmMs: prazo, comando, sinal, executarProcesso },
      );
      const motivo = motivoDaRespostaInvalida(structuredOutput);
      if (motivo) throw new ErroDeRespostaDoAdaptador("claude", motivo, registro);
      resposta = { status: structuredOutput.status, resumo: structuredOutput.resumo, pendente: structuredOutput.pendente };
    } catch (erro) {
      await anexarArquivosSemPedido(erro, mudou);
      throw erro;
    }
    return { modo, ...resposta, registro, arquivosSemPedido: await mudou() };
  };
}
