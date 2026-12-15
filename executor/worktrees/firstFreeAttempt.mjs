// The first attempt of a part whose worktree can be created: no folder and no branch. A dead process may have
// left a worktree without a record, and the one from an earlier attempt is never deleted or reused.
import { existsSync } from "node:fs";
import { runGit } from "./runGit.mjs";
import { worktreeLocation } from "./worktreeLocation.mjs";

/** @returns {Promise<number>} */
export async function firstFreeAttempt({ raizDoRepo, execucao, parte, pastaTemporaria, aPartirDe = 1, git = runGit }) {
  for (let attempt = aPartirDe; ; attempt++) {
    const { pasta: folder, branch } = worktreeLocation({ raizDoRepo, execucao, parte, pastaTemporaria, tentativa: attempt });
    if (existsSync(folder)) continue;
    const existing = await git(["branch", "--list", branch], { cwd: raizDoRepo });
    if (existing.trim() === "") return attempt;
  }
}
