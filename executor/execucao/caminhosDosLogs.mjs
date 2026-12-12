// Onde ficam os logs de uma parte e tentativa: ao lado do registro da execução, fora dos worktrees. Função pura.
import path from "node:path";

export const PASTA_DOS_LOGS = "logs";

/** @returns {{ agy: string, check: string }} */
export function caminhosDosLogs(pastaDaExecucao, parte, tentativa) {
  const base = path.join(pastaDaExecucao, PASTA_DOS_LOGS, `${parte}-t${tentativa}`);
  return { agy: `${base}.agy.log`, check: `${base}.check.log` };
}

/** O log do check completo, rodado na integração no fim. */
export function caminhoDoLogDoCheckFinal(pastaDaExecucao) {
  return path.join(pastaDaExecucao, PASTA_DOS_LOGS, "check-final.log");
}
