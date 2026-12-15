// Expected error: the part's branch moved after it was recorded (a leftover commit from the check or a process),
// so it is no longer what was checked and reviewed.
import { WorktreeError } from "./worktreeError.mjs";

export class BranchOutsideRecordError extends WorktreeError {
  /** @param {{ branchDaParte: string, registrado: string, atual: string }} dados */
  constructor({ branchDaParte, registrado, atual }) {
    super(`the branch ${branchDaParte} is at ${atual}, but the recorded and checked work is ${registrado}`);
    this.name = "BranchOutsideRecordError";
    this.registrado = registrado;
    this.atual = atual;
  }
}
