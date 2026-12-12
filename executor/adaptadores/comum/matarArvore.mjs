// Mata o processo e a árvore dele: taskkill /T /F no Windows, grupo de processos nos outros sistemas.
// Se o taskkill falhar (código diferente de 0 e de 128, "processo não existe"), cai no kill do próprio processo.
import { spawn } from "node:child_process";

/**
 * @param {import("node:child_process").ChildProcess} filho
 * @param {{ plataforma?: string, iniciar?: typeof spawn }} opcoes injetáveis para teste
 */
export function matarArvore(filho, { plataforma = process.platform, iniciar = spawn } = {}) {
  if (filho.pid === undefined) return;
  if (plataforma === "win32") {
    const taskkill = iniciar("taskkill", ["/PID", String(filho.pid), "/T", "/F"], { stdio: "ignore", windowsHide: true });
    taskkill.on("error", () => filho.kill());
    taskkill.on("close", (codigo) => {
      if (codigo !== 0 && codigo !== 128) filho.kill();
    });
    return;
  }
  try {
    process.kill(-filho.pid, "SIGKILL");
  } catch {
    filho.kill("SIGKILL"); // o grupo já não existe; resta o próprio processo
  }
}
