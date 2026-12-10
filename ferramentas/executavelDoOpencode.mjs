// Onde está o executável do OpenCode. No Windows o npm instala um `opencode.cmd`, que o Node só roda por um shell (e um
// shell interpretaria o texto da tarefa); o .exe de verdade mora no pacote, ao lado. Função pura: a plataforma, o PATH
// e a checagem de arquivo entram por parâmetro.
import { join } from "node:path";

export function executavelDoOpencode(plataforma, path, existe) {
  if (plataforma !== "win32") return "opencode";
  for (const pasta of (path ?? "").split(";").filter(Boolean)) {
    const doPacote = join(pasta, "node_modules", "opencode-ai", "bin", "opencode.exe");
    if (existe(doPacote)) return doPacote;
    const solto = join(pasta, "opencode.exe");
    if (existe(solto)) return solto;
  }
  throw new Error("não achei o opencode.exe no PATH; instale com `npm install -g opencode-ai`");
}
