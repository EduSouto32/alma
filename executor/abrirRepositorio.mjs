// Descobre a raiz do repositório git do diretório dado e a pasta temporária do sistema (ambas com realpath).
import { realpath } from "node:fs/promises";
import { tmpdir } from "node:os";
import { ErroDeRepositorio } from "./erroDeRepositorio.mjs";
import { executarGit } from "./worktrees/executarGit.mjs";

/**
 * @param {string} [diretorio]
 * @returns {Promise<{ raizDoRepo: string, pastaTemporaria: string }>}
 * @throws {ErroDeRepositorio}
 */
export async function abrirRepositorio(diretorio = process.cwd()) {
  try {
    const raizDoRepo = await realpath((await executarGit(["rev-parse", "--show-toplevel"], { cwd: diretorio })).trim());
    const pastaTemporaria = await realpath(tmpdir());
    return { raizDoRepo, pastaTemporaria };
  } catch (erro) {
    throw new ErroDeRepositorio(`Não é um repositório git utilizável aqui (${diretorio}): ${erro.message}`, { cause: erro });
  }
}
