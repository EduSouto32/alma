// O baixo nível do adaptador do Claude: roda um agente com um prompt e um esquema JSON e devolve o structured_output.
// O prompt vai pelo stdin (não tem teto de linha). Quem chama valida o structured_output contra o esquema dele:
// a revisão e o adaptador de partes usam esta função. O registro fica FORA da pasta, onde o agente lê, escreve e o diff enxerga.
import { rodarProcesso } from "../comum/rodarProcesso.mjs";
import { validarRegistroForaDaPasta } from "../comum/validarRegistroForaDaPasta.mjs";
import { interpretarSaidaDoClaude } from "./interpretarSaidaDoClaude.mjs";
import { montarArgumentosDoClaude } from "./montarArgumentosDoClaude.mjs";

// Só para o agente travado: uma parte que escreve tela ou caso de uso passa fácil de 10 minutos.
export const PRAZO_PADRAO_EM_MS = 1_800_000;

/**
 * @param {{ agente: import("../../agentes/validarAgente.mjs").Agente, prompt: string, esquema: object, check?: string, caminhoDoPadrao: string }} pedido
 * @param {{ pasta: string, registro: string, prazoEmMs?: number, comando?: string, sinal?: AbortSignal, executarProcesso?: typeof rodarProcesso }} opcoes
 * @returns {Promise<{ structuredOutput: object, permissionDenials: object[], custoEmUsd: number | null }>}
 * @throws {import("../comum/errosDoAdaptador.mjs").ErroDoAdaptador} prazo, saída, resposta, falha (is_error), prompt grande, registro dentro da pasta ou check inválido
 */
export async function rodarClaudeComEsquema(
  { agente, prompt, esquema, check, caminhoDoPadrao },
  { pasta, registro, prazoEmMs = PRAZO_PADRAO_EM_MS, comando = "claude", sinal, executarProcesso = rodarProcesso },
) {
  validarRegistroForaDaPasta(registro, pasta, "claude");
  const argumentos = montarArgumentosDoClaude({ agente, esquema, caminhoDoPadrao, check });
  const saida = await executarProcesso({ comando, argumentos, cwd: pasta, prazoEmMs, registro, entrada: prompt, sinal });
  return interpretarSaidaDoClaude(saida, { registro, prazoEmMs });
}
