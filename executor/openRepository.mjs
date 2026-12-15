// Descobre a raiz do repositório git do diretório dado e a pasta temporária do sistema (ambas com realpath).
import { realpath } from "node:fs/promises";
import { tmpdir } from "node:os";
import { RepositoryError } from "./repositoryError.mjs";
import { runGit } from "./worktrees/runGit.mjs";

/**
 * @param {string} [diretorio]
 * @returns {Promise<{ raizDoRepo: string, pastaTemporaria: string }>}
 * @throws {RepositoryError}
 */
export async function openRepository(diretorio = process.cwd()) {
  try {
    const raizDoRepo = await realpath((await runGit(["rev-parse", "--show-toplevel"], { cwd: diretorio })).trim());
    const pastaTemporaria = await realpath(tmpdir());
    return { raizDoRepo, pastaTemporaria };
  } catch (erro) {
    throw new RepositoryError(`Não é um repositório git utilizável aqui (${diretorio}): ${erro.message}`, { cause: erro });
  }
}
