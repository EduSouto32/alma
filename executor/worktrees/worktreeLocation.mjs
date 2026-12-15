// Where a part's worktree lives and what its branch is called. Pure function, does not touch the disk.
import path from "node:path";
import { isInside } from "./compareFolders.mjs";
import { WorktreeError } from "./worktreeError.mjs";
import { BRANCH_PREFIX } from "./branchPrefix.mjs";

/** Accepted form for the execution and part ids when building the folder and branch (the plan is stricter with the part id). */
export const VALID_ID = /^[a-z0-9][a-z0-9-]*$/;

function validateId(label, value) {
  if (typeof value !== "string" || !VALID_ID.test(value)) {
    throw new WorktreeError(`${label} is invalid (${JSON.stringify(value)}): use only lowercase letters, digits and "-", starting with a letter or digit`);
  }
}

/**
 * Attempt 1 keeps the part's name; from 2 onward, the folder and branch get the `.<n>` suffix (the "." does not exist in the ids,
 * so it never collides with another part). The worktree of an earlier attempt is never reused.
 * @param {{ raizDoRepo: string, execucao: string, parte: string, pastaTemporaria: string, tentativa?: number }} entrada
 * @returns {{ pasta: string, branch: string }}
 */
export function worktreeLocation({ raizDoRepo, execucao, parte, pastaTemporaria, tentativa = 1 }) {
  validateId("execucao", execucao);
  validateId("parte", parte);
  if (!Number.isInteger(tentativa) || tentativa < 1) {
    throw new WorktreeError(`invalid attempt (${JSON.stringify(tentativa)}): use an integer starting at 1`);
  }
  const name = tentativa === 1 ? parte : `${parte}.${tentativa}`;
  if (typeof pastaTemporaria !== "string" || pastaTemporaria.trim() === "") {
    throw new WorktreeError("invalid pastaTemporaria: provide the path of the system temp folder");
  }
  const root = path.resolve(raizDoRepo);
  const folder = path.join(path.dirname(root), `${path.basename(root)}.worktrees`, execucao, name);
  if (isInside(pastaTemporaria, folder)) {
    throw new WorktreeError(`the folder ${folder} is inside the temp folder ${pastaTemporaria}, which the sandbox allows for writing`);
  }
  return { pasta: folder, branch: `${BRANCH_PREFIX}${execucao}/${name}` };
}
