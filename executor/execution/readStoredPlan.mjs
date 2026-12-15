// O plano.json que a execução guardou, validado e conferido com o registro (ids, papéis, objetivo e check).
import { access } from "node:fs/promises";
import path from "node:path";
import { readPlan } from "../plan/readPlan.mjs";
import { ExecutionError } from "./executionError.mjs";
import { PLAN_FILE } from "./writePlan.mjs";

/**
 * @param {string} pastaDaExecucao
 * @param {import("./executionRecord.mjs").RegistroDaExecucao} registro
 * @returns {Promise<{ plano: import("../plan/validatePlan.mjs").Plano, ondas: string[][] }>}
 * @throws {ExecutionError} sem plano.json, plano inválido ou que não bate com o registro
 */
export async function readStoredPlan(pastaDaExecucao, registro) {
  const caminho = path.join(pastaDaExecucao, PLAN_FILE);
  try {
    await access(caminho);
  } catch (erro) {
    throw new ExecutionError(`a execução ${registro.id} não tem ${PLAN_FILE} (${caminho}): sem o plano que ela rodou, não dá para retomar`, { cause: erro });
  }
  const { plano, valido, erros, ondas } = await readPlan(caminho);
  if (!valido) throw new ExecutionError(`o plano guardado da execução ${registro.id} é inválido: ${erros.join("; ")}`);
  const diferencas = diferencasComORegistro(plano, registro);
  if (diferencas.length > 0) throw new ExecutionError(`o plano guardado não bate com o registro da execução ${registro.id}: ${diferencas.join("; ")}`);
  return { plano, ondas };
}

function diferencasComORegistro(plano, registro) {
  const papeisDoRegistro = new Map(registro.partes.map((parte) => [parte.id, parte.papel]));
  const diferencas = [];
  if (plano.objetivo !== registro.objetivo) diferencas.push("o objetivo é outro");
  if (plano.check !== registro.check) diferencas.push("o check é outro");
  for (const parte of plano.partes) {
    if (!papeisDoRegistro.has(parte.id)) diferencas.push(`${parte.id} só está no plano`);
    else if (papeisDoRegistro.get(parte.id) !== parte.papel) diferencas.push(`${parte.id} tem o papel ${parte.papel} no plano e ${papeisDoRegistro.get(parte.id)} no registro`);
  }
  for (const parte of registro.partes) {
    if (!plano.partes.some((item) => item.id === parte.id)) diferencas.push(`${parte.id} só está no registro`);
  }
  return diferencas;
}
