// What the plan requires from the adapters before running any part: one adapter per executor, and a reviewer if any part reviews.
import { ExecutionError } from "./executionError.mjs";
import { executorsWithoutAdapter } from "./executorsWithoutAdapter.mjs";

/**
 * @param {{ plan: import("../plan/validatePlan.mjs").Plan, adapters: Record<string, Function>, reviewer?: Function }} data
 * @throws {ExecutionError}
 */
export function checkPlanAdapters({ plan, adapters, reviewer }) {
  const withoutAdapter = executorsWithoutAdapter(plan, Object.keys(adapters));
  if (withoutAdapter.length > 0) throw new ExecutionError(`the plan has parts without an adapter: ${withoutAdapter.join("; ")}`);
  const toReview = plan.parts.filter((part) => part.review === true).map((part) => part.id);
  if (toReview.length > 0 && typeof reviewer !== "function") {
    throw new ExecutionError(`the plan has parts with review: true (${toReview.join(", ")}), but no reviewer was configured`);
  }
}
