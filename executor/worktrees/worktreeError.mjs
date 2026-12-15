// Expected error of the worktree lifecycle (invalid id, folder or branch already exists, work that would be lost).

export class WorktreeError extends Error {
  constructor(message) {
    super(message);
    this.name = "WorktreeError";
  }
}
