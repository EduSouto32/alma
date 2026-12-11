// Worker do plugin Orca que observa as sessões recentes do Claude e publica mudanças ao painel.
import { homedir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { lerSessoesRecentes } from "./lerSessoesRecentes.mjs";
import { iniciarServidorDaJanela } from "./servidorDaJanela.mjs";
import { abrirEmJanela } from "./abrirEmJanela.mjs";

const INTERVALO_MS = 2_000;
const PASTA_DA_JANELA = join(dirname(fileURLToPath(import.meta.url)), "..", "janela");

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

  let servidorDaJanela = null;

  async function abrirJanela() {
    servidorDaJanela = await iniciarServidorDaJanela({
      pastaDaJanela: PASTA_DA_JANELA,
      obterDados: () => ({ sessoes, geradoEm }),
    });
    abrirEmJanela(servidorDaJanela.url);
  }

  orca.panels.handle("arvore.get", async () => ({ sessoes, geradoEm }));
  orca.panels.handle("janela.abrir", abrirJanela);
  orca.commands.register("arvore.abrirJanela", abrirJanela);

  atualizar();
  const temporizador = setInterval(atualizar, INTERVALO_MS);

  return async () => {
    clearInterval(temporizador);
    await servidorDaJanela?.fechar();
  };
}
