// Expected error: the part conflicts with what is already in the integration.
import { WorktreeError } from "./worktreeError.mjs";

export class MergeConflictError extends WorktreeError {
  /** @param {{ partBranch: string, integrationBranch: string, files: string[] }} data */
  constructor({ partBranch, integrationBranch, files }) {
    super(`${partBranch} conflicts with ${integrationBranch} in: ${files.join(", ")}`);
    this.name = "MergeConflictError";
    this.files = files;
  }
}
