// Roda um git na árvore do dono, com a identidade e os hooks dele, sem shell: a saída inteira vai para um log.
// Passado o prazo, ou abortado o sinal, a árvore de processos é morta e só se devolve depois da morte confirmada:
// `mortoConfirmado: false` quer dizer que pode haver git ou hook vivo escrevendo na árvore.
import { spawn } from "node:child_process";
import { closeSync, openSync, writeSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { matarArvore } from "../adaptadores/comum/matarArvore.mjs";
import { ambienteDoGit, PRAZO_LONGO_EM_MS } from "../worktrees/executarGit.mjs";

export const PRAZO_DE_ENCERRAMENTO_EM_MS = 5_000;
const EH_WINDOWS = process.platform === "win32";

/**
 * @param {string[]} argumentos
 * @param {{ cwd: string, log: string, prazoEmMs?: number, sinal?: AbortSignal, matar?: typeof matarArvore, prazoDeEncerramentoEmMs?: number }} opcoes
 * @returns {Promise<{ codigo: number | null, prazoEsgotado: boolean, abortado: boolean, mortoConfirmado: boolean }>} rejeita só se o git não nasceu
 */
export async function rodarGitDoDono(argumentos, {
  cwd, log, prazoEmMs = PRAZO_LONGO_EM_MS, sinal, matar = matarArvore, prazoDeEncerramentoEmMs = PRAZO_DE_ENCERRAMENTO_EM_MS,
}) {
  if (sinal?.aborted) return { codigo: null, prazoEsgotado: false, abortado: true, mortoConfirmado: true };
  await mkdir(path.dirname(log), { recursive: true });
  const arquivo = openSync(log, "w");
  return new Promise((resolver, rejeitar) => {
    let concluido = false;
    let prazoEsgotado = false;
    let abortado = false;
    let saiu = false;
    let codigoDaSaida = null;
    let aoSair = () => {};
    let temporizador = null;
    let filho;

    const concluir = (acao) => {
      if (concluido) return;
      concluido = true;
      clearTimeout(temporizador);
      sinal?.removeEventListener("abort", aoAbortar);
      closeSync(arquivo);
      acao();
    };
    const resultado = (mortoConfirmado) => ({ codigo: codigoDaSaida, prazoEsgotado, abortado, mortoConfirmado });
    let matando = false;
    async function encerrar() {
      if (saiu || matando) return;
      matando = true;
      let confirmado = false;
      try {
        confirmado = (await matar(filho)) === true;
      } catch {
        confirmado = false;
      }
      if (confirmado && !saiu) {
        // Árvore morta: o "exit" do git é questão de instantes; se não vier, não dá para garantir nada.
        await new Promise((pronto) => {
          aoSair = pronto;
          setTimeout(pronto, prazoDeEncerramentoEmMs).unref();
        });
      }
      concluir(() => resolver(resultado(confirmado && saiu)));
    }
    function aoAbortar() {
      abortado = true;
      encerrar();
    }

    try {
      writeSync(arquivo, `$ git ${argumentos.join(" ")}\n`);
      filho = spawn("git", argumentos, {
        cwd,
        env: ambienteDoGit({ comIdentidadeDoDono: true }),
        detached: !EH_WINDOWS,
        stdio: ["ignore", arquivo, arquivo],
        windowsHide: true,
      });
    } catch (erro) {
      concluir(() => rejeitar(erro));
      return;
    }
    temporizador = setTimeout(() => {
      prazoEsgotado = true;
      encerrar();
    }, prazoEmMs);
    sinal?.addEventListener("abort", aoAbortar, { once: true });
    filho.on("error", (erro) => concluir(() => rejeitar(erro)));
    filho.on("exit", (codigo) => {
      saiu = true;
      codigoDaSaida = codigo;
      aoSair();
      if (!matando) concluir(() => resolver(resultado(true)));
    });
  });
}
