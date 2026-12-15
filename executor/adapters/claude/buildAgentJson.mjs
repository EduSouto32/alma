// The --agents JSON: the neutral agent as Claude defines it inline. StructuredOutput goes into its tools,
// otherwise --json-schema has no way to return the response. Pure function.
import { claudeTools, claudeModel } from "../../agents/forClaude.mjs";

/** @param {import("../../agents/validateAgent.mjs").Agent} agent @returns {string} */
export function buildAgentJson(agent) {
  return JSON.stringify({
    [agent.name]: {
      description: agent.description,
      prompt: agent.body.trim(),
      tools: [...claudeTools(agent), "StructuredOutput"],
      model: claudeModel(agent),
    },
  });
}
