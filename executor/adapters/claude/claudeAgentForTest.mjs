// Monta agentes neutros válidos para os testes do adaptador do Claude.
import { agentText } from "../../agents/agentForTest.mjs";
import { validateAgent } from "../../agents/validateAgent.mjs";

export function agentForTest(trocas = {}) {
  const resultado = validateAgent(agentText({ nome: "implementer", ...trocas }, "\nVocê implementa.\n"), "implementer");
  if (!resultado.valido) throw new Error(resultado.erros.join("; "));
  return resultado.agente;
}

export const withTerminal = () => agentForTest({ ferramentas: "ler, buscar, editar, terminal", porte: "medio" });
export const readOnly = () => agentForTest({ ferramentas: "ler, buscar" });
