// Builds the claude argument list (no shell). The prompt goes through stdin, not here. No acceptEdits nor bypass: permissions
// come only from --allowedTools, and whatever is not in it the "default" mode denies (--restricted and --setting-sources ""
// remove any rule inherited from the user or the project). Pure function.
import { claudeTools } from "../../agents/forClaude.mjs";
import { validateLineSize } from "../shared/validateLineSize.mjs";
import { buildAgentJson } from "./buildAgentJson.mjs";
import { buildPermissionRules } from "./buildPermissionRules.mjs";

/**
 * @param {{ agente: import("../../agents/validateAgent.mjs").Agente, esquema: object, caminhoDoPadrao: string, check?: string }} input
 * @returns {string[]}
 */
export function buildClaudeArguments({ agente, esquema, caminhoDoPadrao, check }) {
  const ferramentas = claudeTools(agente);
  const args = [
    "-p",
    "--restricted",
    "--strict-mcp-config",
    "--setting-sources", "",
    "--permission-mode", "default",
    "--agents", buildAgentJson(agente),
    "--agent", agente.nome,
    "--tools", [...ferramentas, "StructuredOutput"].join(","),
    "--allowedTools", ...buildPermissionRules({ ferramentas, check }),
    "--append-system-prompt-file", caminhoDoPadrao,
    "--output-format", "json",
    "--json-schema", JSON.stringify(esquema),
    "--no-session-persistence",
  ];
  validateLineSize("claude", args);
  return args;
}
