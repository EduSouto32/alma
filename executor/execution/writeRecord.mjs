// Grava o registro da execução em <pasta>/execucao.json de forma atômica.
import { writeJsonAtomic } from "./writeJsonAtomic.mjs";
import { RECORD_FILE } from "./executionRecord.mjs";

/**
 * @param {string} pasta
 * @param {import("./executionRecord.mjs").RegistroDaExecucao} registro
 * @param {import("./writeJsonAtomic.mjs").OperacoesDeFs} [fs]
 * @returns {Promise<string>} caminho final gravado
 */
export const writeRecord = (pasta, registro, fs) => writeJsonAtomic(pasta, RECORD_FILE, "registro", registro, fs);
