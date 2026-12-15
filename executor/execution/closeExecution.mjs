// The end of every execution, new or resumed: writes the final situation to the record.
import { resolveBase } from "../worktrees/resolveBase.mjs";
import { executionStatus } from "./executionStatus.mjs";

export const INTERRUPTION_REASON = "interrupted by signal";

/**
 * A part left "running" because its outcome could not be saved becomes failed; then writes the final situation.
 * If even that is not possible, the error propagates: there is no record left to write to.
 */
export async function closeExecution({
  id, executionFolder, integrationBranch, baseSha, writer, repoRoot, stoppedByQuota, finalCheck, infraError, notes, interrupted, now,
}) {
  const uniqueNotes = [...new Set(notes)];
  try {
    for (const part of writer.record().parts.filter((item) => item.state === "running")) {
      await writer.changePart(part.id, "failed", {
        summary: interrupted && !infraError ? "interrupted" : "infrastructure error: the part's outcome could not be saved",
      });
    }
    const { status, code } = executionStatus({
      stoppedByQuota, interrupted, infraError: infraError !== null,
      states: writer.record().parts.map((part) => part.state), finalCheck,
    });
    const reason = infraError ? `infrastructure error: ${infraError.message}` : interrupted ? INTERRUPTION_REASON : null;
    const sha = await integrationSha(repoRoot, integrationBranch);
    await writer.append({
      integration: integrationBranch && { branch: integrationBranch, base: baseSha, sha },
      status, reason, finalCheck, notes: uniqueNotes, end: now().toISOString(),
    });
    return { id, executionFolder, integrationBranch, status, code, reason, notes: uniqueNotes };
  } catch (error) {
    throw new Error(`could not close the record of execution ${id}: ${error.message}`, { cause: error });
  }
}

/** If the sha cannot be read, it stays null instead of blocking the close; without it, promote refuses the execution. */
async function integrationSha(repoRoot, branch) {
  if (branch === null) return null;
  try {
    return await resolveBase({ repoRoot, base: branch });
  } catch {
    return null;
  }
}
