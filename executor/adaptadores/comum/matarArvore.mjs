// Mata o processo e a árvore dele: taskkill /T /F no Windows, grupo de processos nos outros sistemas.
// Se o taskkill falhar (código diferente de 0 e de 128, "processo não existe"), cai no kill do próprio processo.
// O kill sai na hora; a promessa devolvida diz se a morte foi confirmada: true quando o taskkill terminou bem (Windows)
// ou quando o grupo de processos sumiu (POSIX). Nunca rejeita; false é "não dá para garantir que morreu".
import { spawn } from "node:child_process";
import { setTimeout as esperar } from "node:timers/promises";

export const PRAZO_DE_CONFIRMACAO_EM_MS = 5_000;
export const TENTATIVAS_DO_TASKKILL = 3;
const INTERVALO_DA_SONDAGEM_EM_MS = 25;
const ESPERA_ENTRE_TASKKILLS_EM_MS = 100;

/** `process.kill(alvo, 0)` não mata: só diz se o alvo ainda existe (EPERM é existir sem poder sinalizar). */
function existe(alvo, sinalizar) {
  try {
    sinalizar(alvo, 0);
    return true;
  } catch (erro) {
    return erro.code === "EPERM";
  }
}

async function esperarSumir(alvo, { sinalizar, prazoEmMs }) {
  const limite = Date.now() + prazoEmMs;
  while (existe(alvo, sinalizar)) {
    if (Date.now() >= limite) return false;
    await esperar(INTERVALO_DA_SONDAGEM_EM_MS);
  }
  return true;
}

/** Um taskkill que passa por um processo que acabou de sair devolve erro (ex.: 255) mesmo tendo matado o resto: tenta de novo, e o 128 (a raiz já não existe) confirma. */
async function matarNoWindows(filho, { iniciar, tentativas }) {
  for (let tentativa = 1; tentativa <= tentativas; tentativa++) {
    const codigo = await new Promise((resolver) => {
      const taskkill = iniciar("taskkill", ["/PID", String(filho.pid), "/T", "/F"], { stdio: "ignore", windowsHide: true });
      taskkill.on("error", () => resolver(null));
      taskkill.on("close", resolver);
    });
    if (codigo === 0 || codigo === 128) return true;
    if (tentativa < tentativas) await esperar(ESPERA_ENTRE_TASKKILLS_EM_MS);
  }
  filho.kill();
  return false;
}

/**
 * @param {import("node:child_process").ChildProcess} filho
 * @param {{ plataforma?: string, iniciar?: typeof spawn, sinalizar?: typeof process.kill, prazoDeConfirmacaoEmMs?: number, tentativasDoTaskkill?: number }} opcoes injetáveis para teste
 * @returns {Promise<boolean>} true quando a morte da árvore foi confirmada
 */
export function matarArvore(filho, {
  plataforma = process.platform, iniciar = spawn, sinalizar = process.kill,
  prazoDeConfirmacaoEmMs = PRAZO_DE_CONFIRMACAO_EM_MS, tentativasDoTaskkill = TENTATIVAS_DO_TASKKILL,
} = {}) {
  if (filho.pid === undefined) return Promise.resolve(true);
  if (plataforma === "win32") return matarNoWindows(filho, { iniciar, tentativas: tentativasDoTaskkill });
  try {
    sinalizar(-filho.pid, "SIGKILL");
  } catch {
    filho.kill("SIGKILL"); // o grupo já não existe; resta o próprio processo
    return esperarSumir(filho.pid, { sinalizar, prazoEmMs: prazoDeConfirmacaoEmMs });
  }
  return esperarSumir(-filho.pid, { sinalizar, prazoEmMs: prazoDeConfirmacaoEmMs });
}
