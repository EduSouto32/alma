// Worker do plugin Orca que observa as sessões recentes do Claude e publica mudanças ao painel.
import { homedir } from "node:os";
import { join } from "node:path";
import { lerSessoesRecentes } from "./lerSessoesRecentes.mjs";

const INTERVALO_MS = 2_000;

export default function activate(orca) {
  const pastaDosProjetos = join(homedir(), ".claude", "projects");

  let sessoes = [];
  let geradoEm = Date.now();
  let ultimoJson = "";

  function atualizar() {
    try {
      const agora = Date.now();
      const lidas = lerSessoesRecentes({ pastaDosProjetos, agora });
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

  orca.panels.handle("arvore.get", async () => ({ sessoes, geradoEm }));

  atualizar();
  const temporizador = setInterval(atualizar, INTERVALO_MS);

  return () => clearInterval(temporizador);
}
