// Stores the execution's plan in <folder>/plan.json, so the resume runs the same plan.
import { writeJsonAtomic } from "./writeJsonAtomic.mjs";

export const PLAN_FILE = "plan.json";

/**
 * @param {string} folder
 * @param {import("../plan/validatePlan.mjs").Plan} plan
 * @param {import("./writeJsonAtomic.mjs").FsOperations} [fs]
 * @returns {Promise<string>} final path written
 */
export const writePlan = (folder, plan, fs) => writeJsonAtomic(folder, PLAN_FILE, "plan", plan, fs);
