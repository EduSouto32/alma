// Builds the claude argument list (no shell). The prompt goes through stdin, not here. No acceptEdits nor bypass: permissions
// come only from --allowedTools, and whatever is not in it the "default" mode denies (--restricted and --setting-sources ""
// remove any rule inherited from the user or the project). Pure function.
import { claudeTools } from "../../agents/forClaude.mjs";
import { validateLineSize } from "../shared/validateLineSize.mjs";
import { buildAgentJson } from "./buildAgentJson.mjs";
import { buildPermissionRules } from "./buildPermissionRules.mjs";

/**
 * @param {{ agent: import("../../agents/validateAgent.mjs").Agent, schema: object, standardPath: string, check?: string }} input
 * @returns {string[]}
 */
export function buildClaudeArguments({ agent, schema, standardPath, check }) {
  const tools = claudeTools(agent);
  const args = [
    "-p",
    "--restricted",
    "--strict-mcp-config",
    "--setting-sources", "",
    "--permission-mode", "default",
    "--agents", buildAgentJson(agent),
    "--agent", agent.name,
    "--tools", [...tools, "StructuredOutput"].join(","),
    "--allowedTools", ...buildPermissionRules({ tools, check }),
    "--append-system-prompt-file", standardPath,
    "--output-format", "json",
    "--json-schema", JSON.stringify(schema),
    "--no-session-persistence",
  ];
  validateLineSize("claude", args);
  return args;
}
