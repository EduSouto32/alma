// Executa o git com execFile e argumentos em lista (nunca por shell), sem herdar GIT_DIR e afins, sem prompt e com prazo.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { ErroDoGit } from "./erroDoGit.mjs";

const executar = promisify(execFile);
export const PRAZO_CURTO_EM_MS = 60_000;
export const PRAZO_LONGO_EM_MS = 600_000;
const VARIAVEIS_QUE_REDIRECIONAM_O_GIT = [
  "GIT_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE", "GIT_COMMON_DIR",
  "GIT_OBJECT_DIRECTORY", "GIT_PREFIX", "GIT_ALTERNATE_OBJECT_DIRECTORIES",
];
// a identidade herdada passaria por cima do `-c user.name` dos commits da alma
const VARIAVEIS_DE_IDENTIDADE = [
  "GIT_AUTHOR_NAME", "GIT_AUTHOR_EMAIL", "GIT_AUTHOR_DATE",
  "GIT_COMMITTER_NAME", "GIT_COMMITTER_EMAIL", "GIT_COMMITTER_DATE",
];

/** `comIdentidadeDoDono` mantém GIT_AUTHOR_* e GIT_COMMITTER_*: o commit na árvore do dono usa a identidade dele. */
export function ambienteDoGit({ comIdentidadeDoDono = false } = {}) {
  const ambiente = { ...process.env, GIT_TERMINAL_PROMPT: "0" };
  for (const nome of VARIAVEIS_QUE_REDIRECIONAM_O_GIT) delete ambiente[nome];
  if (!comIdentidadeDoDono) for (const nome of VARIAVEIS_DE_IDENTIDADE) delete ambiente[nome];
  return ambiente;
}

/**
 * @param {string[]} argumentos
 * @param {{ cwd: string, prazoEmMs?: number }} opcoes
 * @returns {Promise<string>} a saída padrão
 */
export async function executarGit(argumentos, { cwd, prazoEmMs = PRAZO_CURTO_EM_MS }) {
  try {
    const { stdout } = await executar("git", argumentos, {
      cwd,
      env: ambienteDoGit(),
      timeout: prazoEmMs,
      windowsHide: true,
      maxBuffer: 16 * 1024 * 1024,
    });
    return stdout;
  } catch (erro) {
    const detalhe = (erro.stderr ?? "").trim() || erro.message;
    throw new ErroDoGit(`git ${argumentos.join(" ")} falhou em ${cwd}: ${detalhe}`, { cause: erro });
  }
}
