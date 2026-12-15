// Localiza o executável do OpenCode no PATH sem depender de shell.
// No Windows o npm instala opencode.cmd, que o Node não inicia com shell: false: procura opencode.exe e,
// ao lado do opencode.cmd, node_modules/opencode-ai/bin/opencode.exe. Nos outros sistemas, procura opencode executável.
import { accessSync, constants, statSync } from "node:fs";
import path from "node:path";

function ehExecutavelNoDisco(caminho, ehWindows) {
  try {
    if (!statSync(caminho).isFile()) return false;
    if (!ehWindows) accessSync(caminho, constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

function lerPath(ambiente) {
  if (typeof ambiente.PATH === "string") return ambiente.PATH;
  const chave = Object.keys(ambiente).find((nome) => nome.toLowerCase() === "path");
  return chave && typeof ambiente[chave] === "string" ? ambiente[chave] : "";
}

/**
 * @param {{
 *   pathEnv?: string,
 *   ambiente?: NodeJS.ProcessEnv,
 *   plataforma?: string,
 *   ehExecutavel?: (caminho: string) => boolean,
 * }} [opcoes]
 * @returns {string | null}
 */
export function localizarOpencode({
  pathEnv,
  ambiente = process.env,
  plataforma = process.platform,
  ehExecutavel,
} = {}) {
  const ehWindows = plataforma === "win32";
  const valorDoPath = pathEnv ?? lerPath(ambiente);
  if (!valorDoPath) return null;

  const verificar = ehExecutavel ?? ((caminho) => ehExecutavelNoDisco(caminho, ehWindows));
  const caminhoDoSistema = ehWindows ? path.win32 : path.posix;
  const separador = ehWindows ? ";" : ":";

  for (const entrada of valorDoPath.split(separador)) {
    const pasta = ehWindows ? entrada.trim().replace(/^"+|"+$/g, "") : entrada;
    if (!pasta) continue;

    if (ehWindows) {
      const direto = caminhoDoSistema.join(pasta, "opencode.exe");
      if (verificar(direto)) return direto;

      const shim = caminhoDoSistema.join(pasta, "opencode.cmd");
      if (verificar(shim)) {
        const doNpm = caminhoDoSistema.join(pasta, "node_modules", "opencode-ai", "bin", "opencode.exe");
        if (verificar(doNpm)) return doNpm;
      }
    } else {
      const executavel = caminhoDoSistema.join(pasta, "opencode");
      if (verificar(executavel)) return executavel;
    }
  }
  return null;
}
