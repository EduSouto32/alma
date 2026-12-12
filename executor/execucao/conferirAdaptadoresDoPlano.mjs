// O que o plano exige dos adaptadores antes de rodar qualquer parte: um adaptador por executor e um revisor se alguma parte revisa.
import { ErroDeExecucao } from "./erroDeExecucao.mjs";
import { executoresSemAdaptador } from "./executoresSemAdaptador.mjs";

/**
 * @param {{ plano: import("../plano/validarPlano.mjs").Plano, adaptadores: Record<string, Function>, revisor?: Function }} dados
 * @throws {ErroDeExecucao}
 */
export function conferirAdaptadoresDoPlano({ plano, adaptadores, revisor }) {
  const semAdaptador = executoresSemAdaptador(plano, Object.keys(adaptadores));
  if (semAdaptador.length > 0) throw new ErroDeExecucao(`o plano tem partes sem adaptador: ${semAdaptador.join("; ")}`);
  const paraRevisar = plano.partes.filter((parte) => parte.revisar === true).map((parte) => parte.id);
  if (paraRevisar.length > 0 && typeof revisor !== "function") {
    throw new ErroDeExecucao(`o plano tem partes com revisar: true (${paraRevisar.join(", ")}), mas nenhum revisor foi configurado`);
  }
}
