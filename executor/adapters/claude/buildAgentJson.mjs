// The --agents JSON: the neutral agent as Claude defines it inline. StructuredOutput goes into its tools,
// otherwise --json-schema has no way to return the response. Pure function.
import { claudeTools, claudeModel } from "../../agents/forClaude.mjs";

/** @param {import("../../agents/validateAgent.mjs").Agente} agent @returns {string} */
export function buildAgentJson(agent) {
  return JSON.stringify({
    [agent.nome]: {
      description: agent.descricao,
      prompt: agent.corpo.trim(),
      tools: [...claudeTools(agent), "StructuredOutput"],
      model: claudeModel(agent),
    },
  });
}
