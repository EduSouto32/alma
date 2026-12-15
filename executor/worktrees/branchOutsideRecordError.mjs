// Expected error: the part's branch moved after it was recorded (a leftover commit from the check or a process),
// so it is no longer what was checked and reviewed.
import { WorktreeError } from "./worktreeError.mjs";

export class BranchOutsideRecordError extends WorktreeError {
  /** @param {{ partBranch: string, recorded: string, current: string }} data */
  constructor({ partBranch, recorded, current }) {
    super(`the branch ${partBranch} is at ${current}, but the recorded and checked work is ${recorded}`);
    this.name = "BranchOutsideRecordError";
    this.recorded = recorded;
    this.current = current;
  }
}
