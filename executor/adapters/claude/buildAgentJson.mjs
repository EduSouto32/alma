// O JSON de --agents: o agente neutro como o Claude o define em linha. StructuredOutput entra nas tools dele,
// senão o --json-schema não tem como devolver a resposta. Função pura.
import { claudeTools, claudeModel } from "../../agents/forClaude.mjs";

/** @param {import("../../agents/validateAgent.mjs").Agente} agente @returns {string} */
export function buildAgentJson(agente) {
  return JSON.stringify({
    [agente.nome]: {
      description: agente.descricao,
      prompt: agente.corpo.trim(),
      tools: [...claudeTools(agente), "StructuredOutput"],
      model: claudeModel(agente),
    },
  });
}
