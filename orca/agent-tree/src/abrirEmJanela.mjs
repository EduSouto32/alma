// Abre uma url numa janela própria de um navegador Chromium (Edge, Chrome ou Brave) em modo app, sem shell.
import { existsSync } from "node:fs";
import { win32 } from "node:path";
import { spawn } from "node:child_process";

export const MENSAGEM_SEM_NAVEGADOR =
  "Não encontrei Edge, Chrome nem Brave neste computador. Instale um deles para abrir a árvore de agentes em janela.";

// Todos aceitam --app: a página abre como janela solta, sem abas nem barra de endereço.
const NAVEGADORES = [
  ["Microsoft", "Edge", "Application", "msedge.exe"],
  ["Google", "Chrome", "Application", "chrome.exe"],
  ["BraveSoftware", "Brave-Browser", "Application", "brave.exe"],
];

export function localizarNavegador(ambiente = process.env, existe = existsSync) {
  // O worker do Orca pode rodar sem as variáveis do Windows; os caminhos padrão ficam de reserva.
  const pastas = [
    ambiente["ProgramFiles(x86)"] ?? "C:\\Program Files (x86)",
    ambiente.ProgramFiles ?? "C:\\Program Files",
    ambiente.LOCALAPPDATA ?? (ambiente.USERPROFILE ? win32.join(ambiente.USERPROFILE, "AppData", "Local") : null),
  ].filter(Boolean);
  for (const partes of NAVEGADORES) {
    const achado = pastas.map((pasta) => win32.join(pasta, ...partes)).find((caminho) => existe(caminho));
    if (achado) return achado;
  }
  return null;
}

export function abrirEmJanela(url, { localizar = localizarNavegador, iniciar = spawn } = {}) {
  const navegador = localizar();
  if (!navegador) throw new Error(MENSAGEM_SEM_NAVEGADOR);
  const processo = iniciar(navegador, [`--app=${url}`, "--new-window"], {
    detached: true,
    stdio: "ignore",
    shell: false,
  });
  processo.on?.("error", (erro) => console.error("[arvore-de-agentes] erro ao abrir o navegador:", erro));
  processo.unref?.();
}
