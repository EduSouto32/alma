// Stores the execution's plan in <folder>/plano.json, so the resume runs the same plan.
import { writeJsonAtomic } from "./writeJsonAtomic.mjs";

export const PLAN_FILE = "plano.json";

/**
 * @param {string} folder
 * @param {import("../plan/validatePlan.mjs").Plano} plan
 * @param {import("./writeJsonAtomic.mjs").OperacoesDeFs} [fs]
 * @returns {Promise<string>} final path written
 */
export const writePlan = (folder, plan, fs) => writeJsonAtomic(folder, PLAN_FILE, "plan", plan, fs);
