// A soulAgents só se instala e sincroniza da pasta principal do repositório. Rodando de um worktree, toda conta passaria a
// apontar para ele, e tudo quebraria quando o worktree fosse apagado (inclusive o gancho que conserta o resto).
import { lstatSync } from "node:fs";
import { join } from "node:path";

/** Num worktree, o `.git` é um arquivo que aponta para o repositório principal; na pasta principal, é uma pasta. */
export function isWorktree(pasta) {
  try {
    return lstatSync(join(pasta, ".git")).isFile();
  } catch (erro) {
    if (erro.code === "ENOENT") return false;
    throw erro;
  }
}
