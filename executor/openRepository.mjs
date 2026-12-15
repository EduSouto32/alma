// Finds the git repository root of the given directory and the system temporary folder (both with realpath).
import { realpath } from "node:fs/promises";
import { tmpdir } from "node:os";
import { RepositoryError } from "./repositoryError.mjs";
import { runGit } from "./worktrees/runGit.mjs";

/**
 * @param {string} [directory]
 * @returns {Promise<{ raizDoRepo: string, pastaTemporaria: string }>}
 * @throws {RepositoryError}
 */
export async function openRepository(directory = process.cwd()) {
  try {
    const raizDoRepo = await realpath((await runGit(["rev-parse", "--show-toplevel"], { cwd: directory })).trim());
    const pastaTemporaria = await realpath(tmpdir());
    return { raizDoRepo, pastaTemporaria };
  } catch (error) {
    throw new RepositoryError(`Not a usable git repository here (${directory}): ${error.message}`, { cause: error });
  }
}
