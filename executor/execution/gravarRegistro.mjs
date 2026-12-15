// Grava o registro da execução em <pasta>/execucao.json de forma atômica.
import { gravarJsonAtomico } from "./gravarJsonAtomico.mjs";
import { ARQUIVO_DO_REGISTRO } from "./registroDaExecucao.mjs";

/**
 * @param {string} pasta
 * @param {import("./registroDaExecucao.mjs").RegistroDaExecucao} registro
 * @param {import("./gravarJsonAtomico.mjs").OperacoesDeFs} [fs]
 * @returns {Promise<string>} caminho final gravado
 */
export const gravarRegistro = (pasta, registro, fs) => gravarJsonAtomico(pasta, ARQUIVO_DO_REGISTRO, "registro", registro, fs);
