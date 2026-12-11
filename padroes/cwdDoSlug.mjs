// O Claude guarda cada projeto em `<perfil>/projects/<slug>/`, e o slug perde o caminho (`:\/` viram `-`).
// O caminho de verdade está no campo `cwd` das transcrições `.jsonl` da pasta.
import { closeSync, openSync, readSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const BYTES_LIDOS = 256 * 1024;
const TRANSCRICOES_VISTAS = 5;

/** O `cwd` das transcrições mais recentes do slug, ou null quando nenhuma o traz. */
export function cwdDoSlug(pastaDoSlug) {
  const transcricoes = readdirSync(pastaDoSlug)
    .filter((nome) => nome.endsWith(".jsonl"))
    .map((nome) => ({ caminho: join(pastaDoSlug, nome), quando: statSync(join(pastaDoSlug, nome)).mtimeMs }))
    .sort((a, b) => b.quando - a.quando)
    .slice(0, TRANSCRICOES_VISTAS);
  for (const { caminho } of transcricoes) {
    const cwd = cwdNoComecoDe(caminho);
    if (cwd) return cwd;
  }
  return null;
}

function cwdNoComecoDe(caminho) {
  const descritor = openSync(caminho, "r");
  try {
    const buffer = Buffer.alloc(BYTES_LIDOS);
    const lidos = readSync(descritor, buffer, 0, BYTES_LIDOS, 0);
    const linhas = buffer.toString("utf8", 0, lidos).split("\n");
    // A última linha pode ter sido cortada pela leitura parcial.
    for (const linha of linhas.slice(0, -1)) {
      try {
        const { cwd } = JSON.parse(linha);
        if (typeof cwd === "string" && cwd !== "") return cwd;
      } catch {
        // Linha que não é JSON não diz nada sobre o caminho: segue para a próxima.
      }
    }
    return null;
  } finally {
    closeSync(descritor);
  }
}
