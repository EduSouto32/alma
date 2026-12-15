// Pure adapter: the neutral agent becomes the Claude Code agent file (frontmatter name/description/tools/model).

const TOOLS = Object.freeze({
  ler: ["Read"],
  buscar: ["Grep", "Glob"],
  editar: ["Edit", "Write"],
  terminal: ["Bash"],
});
const MODELS = Object.freeze({ leve: "haiku", medio: "sonnet" });

/** @param {import("./validateAgent.mjs").Agente} agent @returns {string[]} the Claude tools, in the order of the source */
export function claudeTools(agent) {
  return agent.ferramentas.flatMap((capability) => TOOLS[capability]);
}

/** @param {import("./validateAgent.mjs").Agente} agent @returns {string} */
export function claudeModel(agent) {
  return MODELS[agent.porte];
}

/**
 * The order of the tools follows the source; each capability expands in its place.
 * @param {import("./validateAgent.mjs").Agente} agent
 * @returns {string}
 */
export function forClaude(agent) {
  const tools = claudeTools(agent).join(", ");
  const notice = `<!-- Gerado de agents/${agent.nome}.md por executor/generateAgents.mjs. Edite lá, não aqui. -->`;
  return `---\nname: ${agent.nome}\ndescription: ${agent.descricao}\ntools: ${tools}\nmodel: ${claudeModel(agent)}\n---\n${notice}\n${agent.corpo.startsWith("\n") ? "" : "\n"}${agent.corpo}`;
}
