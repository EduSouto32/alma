// Builds valid neutral agents for the Claude adapter tests.
import { agentText } from "../../agents/agentForTest.mjs";
import { validateAgent } from "../../agents/validateAgent.mjs";

export function agentForTest(overrides = {}) {
  const result = validateAgent(agentText({ nome: "implementer", ...overrides }, "\nYou implement.\n"), "implementer");
  if (!result.valido) throw new Error(result.erros.join("; "));
  return result.agente;
}

export const withTerminal = () => agentForTest({ ferramentas: "ler, buscar, editar, terminal", porte: "medio" });
export const readOnly = () => agentForTest({ ferramentas: "ler, buscar" });
