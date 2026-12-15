// O que o plano exige dos adaptadores antes de rodar qualquer parte: um adaptador por executor e um reviewer se alguma parte revisa.
import { ExecutionError } from "./executionError.mjs";
import { executorsWithoutAdapter } from "./executorsWithoutAdapter.mjs";

/**
 * @param {{ plano: import("../plan/validatePlan.mjs").Plano, adaptadores: Record<string, Function>, reviewer?: Function }} dados
 * @throws {ExecutionError}
 */
export function checkPlanAdapters({ plano, adaptadores, reviewer }) {
  const semAdaptador = executorsWithoutAdapter(plano, Object.keys(adaptadores));
  if (semAdaptador.length > 0) throw new ExecutionError(`o plano tem partes sem adaptador: ${semAdaptador.join("; ")}`);
  const paraRevisar = plano.partes.filter((parte) => parte.revisar === true).map((parte) => parte.id);
  if (paraRevisar.length > 0 && typeof reviewer !== "function") {
    throw new ExecutionError(`o plano tem partes com revisar: true (${paraRevisar.join(", ")}), mas nenhum reviewer foi configurado`);
  }
}
