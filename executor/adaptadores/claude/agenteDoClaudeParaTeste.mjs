// Monta agentes neutros válidos para os testes do adaptador do Claude.
import { textoDeAgente } from "../../agentes/agenteParaTeste.mjs";
import { validarAgente } from "../../agentes/validarAgente.mjs";

export function agenteParaTeste(trocas = {}) {
  const resultado = validarAgente(textoDeAgente({ nome: "implementador", ...trocas }, "\nVocê implementa.\n"), "implementador");
  if (!resultado.valido) throw new Error(resultado.erros.join("; "));
  return resultado.agente;
}

export const comTerminal = () => agenteParaTeste({ ferramentas: "ler, buscar, editar, terminal", porte: "medio" });
export const soLeitura = () => agenteParaTeste({ ferramentas: "ler, buscar" });
