// Worker of the Orca plugin that watches recent Claude sessions and publishes changes to the panel.
import { homedir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { readRecentSessions } from "./readRecentSessions.mjs";
import { startWindowServer } from "./windowServer.mjs";
import { openInWindow } from "./openInWindow.mjs";

const INTERVAL_MS = 2_000;
const WINDOW_FOLDER = join(dirname(fileURLToPath(import.meta.url)), "..", "window");

export default function activate(orca) {
  const pastaDosProjetos = join(homedir(), ".claude", "projects");

  let sessoes = [];
  let geradoEm = Date.now();
  let lastJson = "";

  function refresh() {
    try {
      const agora = Date.now();
      const read = readRecentSessions({ pastaDosProjetos, agora });
      const serialized = JSON.stringify(read);
      if (serialized === lastJson) return;

      lastJson = serialized;
      sessoes = read;
      geradoEm = agora;
      orca.panels.post("arvore.mudou", { sessoes, geradoEm });
    } catch (error) {
      console.error("[agent-tree] failed to update sessions:", error);
    }
  }

  let windowServer = null;

  async function openWindow() {
    windowServer = await startWindowServer({
      pastaDaJanela: WINDOW_FOLDER,
      obterDados: () => ({ sessoes, geradoEm }),
    });
    openInWindow(windowServer.url);
  }

  orca.panels.handle("arvore.get", async () => ({ sessoes, geradoEm }));
  orca.panels.handle("janela.abrir", openWindow);
  orca.commands.register("arvore.abrirJanela", openWindow);

  refresh();
  const timer = setInterval(refresh, INTERVAL_MS);

  return async () => {
    clearInterval(timer);
    await windowServer?.fechar();
  };
}
