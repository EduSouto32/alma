// A cópia do projeto que vai para o container: só o que o git versiona (ou versionaria: novos e não ignorados) e que a
// NVIDIA pode ler. O que fica fora do git (.env, chaves locais, node_modules) e o que o OpenCode bloqueia nunca entram.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { bloqueado, regrasDeLeitura } from "./bloqueiosDoOpencode.mjs";

const CONFIGURACOES_DO_PROJETO = ["opencode.json", "opencode.jsonc", ".opencode/opencode.json", ".opencode/opencode.jsonc"];

/** As regras de leitura que valem no projeto: as globais e depois as do projeto, como o OpenCode as junta. */
export function regrasDoProjeto(projeto, configuracaoGlobal) {
  const textos = [readFileSync(configuracaoGlobal, "utf8")];
  for (const nome of CONFIGURACOES_DO_PROJETO) {
    const caminho = join(projeto, nome);
    if (existsSync(caminho)) textos.push(readFileSync(caminho, "utf8"));
  }
  return textos.flatMap(regrasDeLeitura);
}

/**
 * Os arquivos do projeto, separados entre os que vão para o container e os que a NVIDIA não pode ler.
 * @returns {{ visiveis: string[], bloqueados: string[] }} caminhos relativos, com barra normal, em ordem
 */
export function arquivosDoProjeto(projeto, regras) {
  const saida = execFileSync("git", ["-C", projeto, "ls-files", "--cached", "--others", "--exclude-standard", "-z"], {
    encoding: "utf8",
    maxBuffer: 256 * 1024 * 1024,
  });
  const existentes = [...new Set(saida.split("\0").filter(Boolean))]
    .filter((relativo) => {
      const caminho = join(projeto, relativo);
      return existsSync(caminho) && statSync(caminho).isFile();
    })
    .sort();
  const visiveis = [];
  const bloqueados = [];
  for (const relativo of existentes) (bloqueado(relativo, regras) ? bloqueados : visiveis).push(relativo);
  return { visiveis, bloqueados };
}

/** Uma impressão digital do código: muda se qualquer arquivo visível mudar, entrar ou sair. */
export function impressaoDosArquivos(projeto, arquivos) {
  const hash = createHash("sha256");
  for (const relativo of arquivos) {
    hash.update(relativo).update("\0").update(readFileSync(join(projeto, relativo))).update("\0");
  }
  return `sha256:${hash.digest("hex").slice(0, 16)}`;
}

/** Copia os arquivos para `destino`, mantendo as pastas. */
export function copiarArquivos(projeto, arquivos, destino) {
  for (const relativo of arquivos) {
    const alvo = join(destino, relativo);
    mkdirSync(dirname(alvo), { recursive: true });
    copyFileSync(join(projeto, relativo), alvo);
  }
}
