// Roda o comando de check do plano numa pasta, por shell (o comando é texto, como "npm test"), com a saída inteira
// num log e prazo com morte da árvore de processos. O log é um arquivo (sem pipe), então o exit basta para terminar.
import { spawn } from "node:child_process";
import { closeSync, openSync, writeSync } from "node:fs";
import { matarArvore } from "../adaptadores/comum/matarArvore.mjs";

export const PRAZO_DO_CHECK_EM_MS = 600_000;
export const PRAZO_DE_ENCERRAMENTO_DO_CHECK_EM_MS = 5_000;
const EH_WINDOWS = process.platform === "win32";

/**
 * Passado o prazo (ou abortado o sinal) a árvore é morta, e só resolve com o exit e a resposta do `matar`; se não vierem em
 * prazoDeEncerramentoEmMs, resolve mesmo assim.
 * @param {{ comando: string, cwd: string, log: string, prazoEmMs?: number, sinal?: AbortSignal,
 *           prazoDeEncerramentoEmMs?: number, iniciar?: typeof spawn, matar?: typeof matarArvore }} dados
 * @returns {Promise<{ codigo: number | null, prazoEsgotado: boolean, abortado: boolean }>}
 *   nunca rejeita por código, prazo ou aborto; rejeita se o processo não nasceu
 */
export function rodarCheck({
  comando, cwd, log, prazoEmMs = PRAZO_DO_CHECK_EM_MS, sinal,
  prazoDeEncerramentoEmMs = PRAZO_DE_ENCERRAMENTO_DO_CHECK_EM_MS, iniciar = spawn, matar = matarArvore,
}) {
  return new Promise((resolver, rejeitar) => {
    if (sinal?.aborted) {
      resolver({ codigo: null, prazoEsgotado: false, abortado: true });
      return;
    }
    const arquivo = openSync(log, "w");
    let encerrado = false;
    let prazoEsgotado = false;
    let abortado = false;
    let temporizadorDoPrazo = null;
    let temporizadorDoEncerramento = null;
    let filho = null;
    let morte = null;
    let codigoDaSaida = null;

    // Única saída: fecha o log e resolve (ou rejeita) uma vez só, venha o evento que vier primeiro.
    const concluir = (acao) => {
      if (encerrado) return;
      encerrado = true;
      clearTimeout(temporizadorDoPrazo);
      clearTimeout(temporizadorDoEncerramento);
      sinal?.removeEventListener("abort", aoAbortar);
      closeSync(arquivo);
      acao();
    };
    const encerrarArvore = () => {
      morte ??= Promise.resolve(matar(filho));
      temporizadorDoEncerramento ??= setTimeout(
        () => concluir(() => resolver({ codigo: codigoDaSaida, prazoEsgotado, abortado })),
        prazoDeEncerramentoEmMs,
      );
    };
    function aoAbortar() {
      abortado = true;
      encerrarArvore();
    }

    try {
      writeSync(arquivo, `$ ${comando}\n`);
      filho = iniciar(comando, {
        cwd,
        shell: true,
        detached: !EH_WINDOWS, // grupo próprio, para matar a árvore
        stdio: ["ignore", arquivo, arquivo],
        windowsHide: true,
      });
    } catch (erro) {
      concluir(() => rejeitar(erro));
      return;
    }
    temporizadorDoPrazo = setTimeout(() => {
      prazoEsgotado = true;
      encerrarArvore();
    }, prazoEmMs);
    sinal?.addEventListener("abort", aoAbortar, { once: true });
    filho.on("error", (erro) => concluir(() => rejeitar(erro)));
    filho.on("exit", async (codigo) => {
      codigoDaSaida = codigo;
      if (morte) await morte;
      concluir(() => resolver({ codigo, prazoEsgotado, abortado }));
    });
  });
}
