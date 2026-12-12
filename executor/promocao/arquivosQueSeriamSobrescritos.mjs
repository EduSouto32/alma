// Os caminhos que a árvore nova traz e que já existem no disco sem estar rastreados no HEAD (em geral, arquivo ignorado
// pelo .gitignore): o `read-tree -u` os sobrescreveria em silêncio. Cobre arquivo no lugar de pasta e pasta no lugar de arquivo.
import { lstat } from "node:fs/promises";
import path from "node:path";
import { executarGit } from "../worktrees/executarGit.mjs";

async function tipoNoDisco(caminho) {
  try {
    return (await lstat(caminho)).isDirectory() ? "pasta" : "arquivo";
  } catch (erro) {
    if (erro.code === "ENOENT" || erro.code === "ENOTDIR") return null;
    throw erro;
  }
}

/** Rastreado no HEAD (índice == HEAD, a árvore está limpa): o próprio caminho ou algo dentro dele. `icase` cobre o Windows. */
async function estaRastreado(git, raizDoRepo, caminho) {
  const saida = await git(["ls-files", "-z", "--", `:(icase,literal)${caminho}`], { cwd: raizDoRepo });
  return saida !== "";
}

/** Os caminhos a verificar: cada arquivo que entra e as pastas acima dele. */
function caminhosEnvolvidos(arquivo) {
  const partes = arquivo.split("/");
  return partes.map((_, indice) => partes.slice(0, indice + 1).join("/"));
}

/** @returns {Promise<string[]>} vazio quando nada seria sobrescrito */
export async function arquivosQueSeriamSobrescritos({ raizDoRepo, head, arvore, git = executarGit }) {
  const saida = await git(["diff-tree", "-r", "--name-only", "--diff-filter=A", "-z", head, arvore], { cwd: raizDoRepo });
  const entram = saida.split("\0").filter((caminho) => caminho !== "");
  const conflitos = new Set();
  const vistos = new Map();
  for (const arquivo of entram) {
    for (const caminho of caminhosEnvolvidos(arquivo)) {
      if (!vistos.has(caminho)) {
        const tipo = await tipoNoDisco(path.join(raizDoRepo, caminho));
        // uma pasta no caminho de um arquivo que entra é normal; já o próprio arquivo, ou um arquivo no lugar da pasta, não
        const incomoda = tipo === "arquivo" || (tipo === "pasta" && caminho === arquivo);
        vistos.set(caminho, incomoda && !(await estaRastreado(git, raizDoRepo, caminho)));
      }
      if (vistos.get(caminho)) conflitos.add(caminho);
    }
  }
  return [...conflitos];
}
