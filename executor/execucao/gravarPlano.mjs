// Guarda o plano da execução em <pasta>/plano.json, para a retomada rodar o mesmo plano.
import { gravarJsonAtomico } from "./gravarJsonAtomico.mjs";

export const ARQUIVO_DO_PLANO = "plano.json";

/**
 * @param {string} pasta
 * @param {import("../plano/validarPlano.mjs").Plano} plano
 * @param {import("./gravarJsonAtomico.mjs").OperacoesDeFs} [fs]
 * @returns {Promise<string>} caminho final gravado
 */
export const gravarPlano = (pasta, plano, fs) => gravarJsonAtomico(pasta, ARQUIVO_DO_PLANO, "plano", plano, fs);
