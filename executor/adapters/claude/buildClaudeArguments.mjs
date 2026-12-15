// Monta a lista de argumentos do claude (sem shell). O prompt vai pelo stdin, não aqui. Sem acceptEdits nem bypass: as
// permissões vêm só do --allowedTools, e o que não está nele o modo "default" nega (o --restricted e o --setting-sources ""
// tiram qualquer regra herdada do usuário ou do projeto). Função pura.
import { claudeTools } from "../../agents/forClaude.mjs";
import { validateLineSize } from "../shared/validateLineSize.mjs";
import { buildAgentJson } from "./buildAgentJson.mjs";
import { buildPermissionRules } from "./buildPermissionRules.mjs";

/**
 * @param {{ agente: import("../../agents/validateAgent.mjs").Agente, esquema: object, caminhoDoPadrao: string, check?: string }} entrada
 * @returns {string[]}
 */
export function buildClaudeArguments({ agente, esquema, caminhoDoPadrao, check }) {
  const ferramentas = claudeTools(agente);
  const argumentos = [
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
  validateLineSize("claude", argumentos);
  return argumentos;
}
