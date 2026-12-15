// A chave da memória de um projeto é o nome da pasta do repositório principal; todos os worktrees dele a compartilham.
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { basename, dirname } from "node:path";

const semBarraFinal = (caminho) => caminho.trim().replaceAll("\\", "/").replace(/\/+$/, "");

/**
 * A chave a partir do `git-common-dir`, ou null quando ele não dá um nome de repositório que sirva:
 * vazio, raiz de drive, submódulo (dentro de `.git/modules`). Repositório bare usa o nome sem `.git`. Função pura.
 */
export function chaveDoCaminhoComum(comum) {
  const caminho = semBarraFinal(comum);
  if (caminho === "" || caminho.includes("/.git/modules/")) return null;
  const nome = basename(caminho) === ".git" ? basename(dirname(caminho)) : basename(caminho).replace(/\.git$/, "");
  return /^[^/\\:]+$/.test(nome) && nome !== "." && nome !== ".." ? nome : null;
}

/**
 * O repositório principal de `pasta` (a chave e o caminho dele), ou null quando ela não existe, não está num
 * repositório git ou o repositório não dá uma chave. Git ausente, antigo ou com outro erro sobe como exceção
 * (não é "sem chave"). Num worktree, é o repositório principal, não o worktree.
 * @returns {{ chave: string, caminho: string } | null}
 */
export function repositorioPrincipalDe(pasta, executavel = "git") {
  if (!existsSync(pasta)) return null;
  try {
    const comum = execFileSync(executavel, ["-C", pasta, "rev-parse", "--path-format=absolute", "--git-common-dir"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      env: { ...process.env, LC_ALL: "C" },
    });
    const chave = chaveDoCaminhoComum(comum);
    if (chave === null) return null;
    const caminho = semBarraFinal(comum);
    return { chave, caminho: basename(caminho) === ".git" ? dirname(caminho) : caminho };
  } catch (erro) {
    if (/not a git repository/i.test(String(erro.stderr))) return null;
    const motivo = erro.code === "ENOENT" ? "git não encontrado" : String(erro.stderr || erro.message).trim();
    throw new Error(`não consegui consultar o git em ${pasta}: ${motivo}`);
  }
}

/** Só a chave de `repositorioPrincipalDe`: o nome da pasta do repositório principal, ou null. */
export function chaveDoRepositorio(pasta, executavel = "git") {
  return repositorioPrincipalDe(pasta, executavel)?.chave ?? null;
}
