// Pure adapter: the neutral agent becomes the Claude Code agent file (frontmatter name/description/tools/model).

const TOOLS = Object.freeze({
  read: ["Read"],
  search: ["Grep", "Glob"],
  edit: ["Edit", "Write"],
  terminal: ["Bash"],
});
const MODELS = Object.freeze({ light: "haiku", medium: "sonnet" });

/** @param {import("./validateAgent.mjs").Agent} agent @returns {string[]} the Claude tools, in the order of the source */
export function claudeTools(agent) {
  return agent.tools.flatMap((capability) => TOOLS[capability]);
}

/** @param {import("./validateAgent.mjs").Agent} agent @returns {string} */
export function claudeModel(agent) {
  return MODELS[agent.size];
}

/**
 * The order of the tools follows the source; each capability expands in its place.
 * @param {import("./validateAgent.mjs").Agent} agent
 * @returns {string}
 */
export function forClaude(agent) {
  const tools = claudeTools(agent).join(", ");
  const notice = `<!-- Generated from agents/${agent.name}.md by executor/generateAgents.mjs. Edit it there, not here. -->`;
  return `---\nname: ${agent.name}\ndescription: ${agent.description}\ntools: ${tools}\nmodel: ${claudeModel(agent)}\n---\n${notice}\n${agent.body.startsWith("\n") ? "" : "\n"}${agent.body}`;
}
