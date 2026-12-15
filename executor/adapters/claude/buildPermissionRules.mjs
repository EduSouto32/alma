// Claude's --allowedTools rules: the agent's tools without bare Bash and, if it has a terminal,
// only the check and reading git. Each rule goes as one argument. Pure function.
// The terminal rules are EXACT, without ":*": the prefix would accept an extra argument, and `git diff --output=../x` would write
// outside the folder, or the check would receive options that change what it does. Exact, the rule only matches the whole command.
import { ClaudeInvalidCheckError } from "./claudeErrors.mjs";

const GIT_READ_RULES = Object.freeze(["Bash(git status)", "Bash(git status --short)", "Bash(git diff)", "Bash(git diff HEAD)"]);

function validateCheck(check) {
  if (typeof check !== "string" || check.trim() === "") throw new ClaudeInvalidCheckError(check, "is empty");
  if (/[()*\r\n]/.test(check)) throw new ClaudeInvalidCheckError(check, "parentheses and line breaks break the rule, and * would become a wildcard");
}

/**
 * @param {{ ferramentas: string[], check?: string }} input tools already in Claude's name (Read, Bash...)
 * @returns {string[]}
 * @throws {ClaudeInvalidCheckError} only when the agent has a terminal and the check is given and invalid
 */
export function buildPermissionRules({ ferramentas, check }) {
  const rules = ferramentas.filter((tool) => tool !== "Bash");
  if (!ferramentas.includes("Bash")) return rules;
  if (check !== undefined) {
    validateCheck(check);
    rules.push(`Bash(${check.trim()})`);
  }
  return [...rules, ...GIT_READ_RULES];
}
