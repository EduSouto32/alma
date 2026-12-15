// What the plan requires from the adapters before running any part: one adapter per executor, and a reviewer if any part reviews.
import { ExecutionError } from "./executionError.mjs";
import { executorsWithoutAdapter } from "./executorsWithoutAdapter.mjs";

/**
 * @param {{ plano: import("../plan/validatePlan.mjs").Plano, adaptadores: Record<string, Function>, reviewer?: Function }} dados
 * @throws {ExecutionError}
 */
export function checkPlanAdapters({ plano, adaptadores, reviewer }) {
  const withoutAdapter = executorsWithoutAdapter(plano, Object.keys(adaptadores));
  if (withoutAdapter.length > 0) throw new ExecutionError(`the plan has parts without an adapter: ${withoutAdapter.join("; ")}`);
  const toReview = plano.partes.filter((parte) => parte.revisar === true).map((parte) => parte.id);
  if (toReview.length > 0 && typeof reviewer !== "function") {
    throw new ExecutionError(`the plan has parts with revisar: true (${toReview.join(", ")}), but no reviewer was configured`);
  }
}
