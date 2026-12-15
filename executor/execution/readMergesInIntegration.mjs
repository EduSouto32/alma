// Which parts have already been merged into the integration, reading the git history: the merge commit (author soulAgents, first parent
// on the integration line) is the proof of the merge; the record may not have managed to save it.
import { SOUL_AGENTS_EMAIL } from "../worktrees/soulAgentsIdentity.mjs";
import { runGit } from "../worktrees/runGit.mjs";
import { partMergeMessage } from "./mergeMessage.mjs";

/**
 * @param {{ repoRoot: string, base: string, integrationBranch: string, partIds: string[], git?: typeof runGit }} data
 * @returns {Promise<Set<string>>} the ids of the parts with a merge commit in base..integration
 */
export async function readMergesInIntegration({ repoRoot, base, integrationBranch, partIds, git = runGit }) {
  const output = await git(
    ["log", "--first-parent", "--merges", "--format=%ae%x09%s", `${base}..refs/heads/${integrationBranch}`, "--"],
    { cwd: repoRoot },
  );
  const subjects = new Set();
  for (const line of output.split("\n")) {
    const [email, ...subject] = line.split("\t");
    if (email === SOUL_AGENTS_EMAIL) subjects.add(subject.join("\t"));
  }
  return new Set(partIds.filter((id) => subjects.has(partMergeMessage(id))));
}
