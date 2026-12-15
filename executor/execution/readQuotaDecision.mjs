// Pergunta a cota a standards/quota.mjs (o Claude e o Gemini) e devolve a decisão. É a leitura padrão; os testes injetam outra.
import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { quotaExitDecision } from "./quotaExitDecision.mjs";
import { ExecutionError } from "./executionError.mjs";

const executar = promisify(execFile);
const PRAZO_EM_MS = 60_000;
const SCRIPT_DA_COTA = fileURLToPath(new URL("../../standards/quota.mjs", import.meta.url));

/** @returns {Promise<string>} "normal", "gemini-no-limite", "claude-no-limite" ou "os-dois-no-limite" */
export async function readQuotaDecision() {
  try {
    const { stdout } = await executar(process.execPath, [SCRIPT_DA_COTA], {
      encoding: "utf8",
      timeout: PRAZO_EM_MS,
      windowsHide: true,
    });
    return quotaExitDecision(stdout);
  } catch (erro) {
    if (erro instanceof ExecutionError) throw erro;
    throw new ExecutionError(`não deu para ler a cota (standards/quota.mjs): ${erro.message}`, { cause: erro });
  }
}
