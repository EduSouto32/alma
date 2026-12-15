// Pergunta a cota a standards/cota.mjs (o Claude e o Gemini) e devolve a decisão. É a leitura padrão; os testes injetam outra.
import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { decisaoDaSaidaDaCota } from "./decisaoDaSaidaDaCota.mjs";
import { ErroDeExecucao } from "./erroDeExecucao.mjs";

const executar = promisify(execFile);
const PRAZO_EM_MS = 60_000;
const SCRIPT_DA_COTA = fileURLToPath(new URL("../../standards/cota.mjs", import.meta.url));

/** @returns {Promise<string>} "normal", "gemini-no-limite", "claude-no-limite" ou "os-dois-no-limite" */
export async function lerDecisaoDaCota() {
  try {
    const { stdout } = await executar(process.execPath, [SCRIPT_DA_COTA], {
      encoding: "utf8",
      timeout: PRAZO_EM_MS,
      windowsHide: true,
    });
    return decisaoDaSaidaDaCota(stdout);
  } catch (erro) {
    if (erro instanceof ErroDeExecucao) throw erro;
    throw new ErroDeExecucao(`não deu para ler a cota (standards/cota.mjs): ${erro.message}`, { cause: erro });
  }
}
