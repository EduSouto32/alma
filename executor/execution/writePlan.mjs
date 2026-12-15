// Guarda o plano da execução em <pasta>/plano.json, para a retomada rodar o mesmo plano.
import { writeJsonAtomic } from "./writeJsonAtomic.mjs";

export const PLAN_FILE = "plano.json";

/**
 * @param {string} pasta
 * @param {import("../plan/validatePlan.mjs").Plano} plano
 * @param {import("./writeJsonAtomic.mjs").OperacoesDeFs} [fs]
 * @returns {Promise<string>} caminho final gravado
 */
export const writePlan = (pasta, plano, fs) => writeJsonAtomic(pasta, PLAN_FILE, "plano", plano, fs);
