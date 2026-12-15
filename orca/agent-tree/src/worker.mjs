// Worker do plugin Orca que observa as sessões recentes do Claude e publica mudanças ao painel.
import { homedir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { readRecentSessions } from "./readRecentSessions.mjs";
import { startWindowServer } from "./windowServer.mjs";
import { openInWindow } from "./openInWindow.mjs";

const INTERVALO_MS = 2_000;
const PASTA_DA_JANELA = join(dirname(fileURLToPath(import.meta.url)), "..", "window");

export default function activate(orca) {
  const pastaDosProjetos = join(homedir(), ".claude", "projects");

  let sessoes = [];
  let geradoEm = Date.now();
  let ultimoJson = "";

  function atualizar() {
    try {
      const agora = Date.now();
      const lidas = readRecentSessions({ pastaDosProjetos, agora });
      const serializado = JSON.stringify(lidas);
      if (serializado === ultimoJson) return;

      ultimoJson = serializado;
      sessoes = lidas;
      geradoEm = agora;
      orca.panels.post("arvore.mudou", { sessoes, geradoEm });
    } catch (erro) {
      console.error("[arvore-de-agentes] erro ao atualizar sessões:", erro);
    }
  }

  let windowServer = null;

  async function abrirJanela() {
    windowServer = await startWindowServer({
      pastaDaJanela: PASTA_DA_JANELA,
      obterDados: () => ({ sessoes, geradoEm }),
    });
    openInWindow(windowServer.url);
  }

  orca.panels.handle("arvore.get", async () => ({ sessoes, geradoEm }));
  orca.panels.handle("janela.abrir", abrirJanela);
  orca.commands.register("arvore.abrirJanela", abrirJanela);

  atualizar();
  const temporizador = setInterval(atualizar, INTERVALO_MS);

  return async () => {
    clearInterval(temporizador);
    await windowServer?.fechar();
  };
}
