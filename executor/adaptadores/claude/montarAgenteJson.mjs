// O JSON de --agents: o agente neutro como o Claude o define em linha. StructuredOutput entra nas tools dele,
// senão o --json-schema não tem como devolver a resposta. Função pura.
import { ferramentasDoClaude, modeloDoClaude } from "../../agentes/paraClaude.mjs";

/** @param {import("../../agentes/validarAgente.mjs").Agente} agente @returns {string} */
export function montarAgenteJson(agente) {
  return JSON.stringify({
    [agente.nome]: {
      description: agente.descricao,
      prompt: agente.corpo.trim(),
      tools: [...ferramentasDoClaude(agente), "StructuredOutput"],
      model: modeloDoClaude(agente),
    },
  });
}
