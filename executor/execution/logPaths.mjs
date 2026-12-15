// Onde ficam os logs de uma parte e tentativa: ao lado do registro da execução, fora dos worktrees. Função pura.
// Cada passo tem o seu arquivo: a correção e a re-revisão não sobrescrevem os da primeira rodada.
import path from "node:path";

export const LOGS_FOLDER = "logs";

/** @returns {{ agy: string, check: string, diff: string, revisao: string, correcao: string, checkDaCorrecao: string, diffDaCorrecao: string, reRevisao: string }} */
export function logPaths(pastaDaExecucao, parte, tentativa) {
  const base = path.join(pastaDaExecucao, LOGS_FOLDER, `${parte}-t${tentativa}`);
  return {
    agy: `${base}.agy.log`,
    check: `${base}.check.log`,
    diff: `${base}.diff`,
    revisao: `${base}.revisao.log`,
    correcao: `${base}.correcao.agy.log`,
    checkDaCorrecao: `${base}.correcao.check.log`,
    diffDaCorrecao: `${base}.correcao.diff`,
    reRevisao: `${base}.re-revisao.log`,
  };
}

/** O log do check completo, rodado na integração no fim. */
export function finalCheckLogPath(pastaDaExecucao) {
  return path.join(pastaDaExecucao, LOGS_FOLDER, "check-final.log");
}
