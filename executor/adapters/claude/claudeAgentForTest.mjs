// Builds valid neutral agents for the Claude adapter tests.
import { agentText } from "../../agents/agentForTest.mjs";
import { validateAgent } from "../../agents/validateAgent.mjs";

export function agentForTest(overrides = {}) {
  const result = validateAgent(agentText({ name: "implementer", ...overrides }, "\nYou implement.\n"), "implementer");
  if (!result.valid) throw new Error(result.errors.join("; "));
  return result.agent;
}

export const withTerminal = () => agentForTest({ tools: "read, search, edit, terminal", size: "medium" });
export const readOnly = () => agentForTest({ tools: "read, search" });
