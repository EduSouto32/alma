// Promotion failure after it started (red check, hook, commit, interruption, infrastructure): exit code 1.
// `stash` is the SHA of the state saved before undoing, when there was something to save.
// `dirtyTree` says the owner's tree may have promotion changes that were not undone.

export class PromotionFailure extends Error {
  /** @param {string} message  @param {{ stash?: string | null, dirtyTree?: boolean, interrupted?: boolean, cause?: unknown }} [options] */
  constructor(message, { stash = null, dirtyTree = false, interrupted = false, cause } = {}) {
    super(message, { cause });
    this.name = "PromotionFailure";
    this.stash = stash;
    this.dirtyTree = dirtyTree;
    this.interrupted = interrupted;
  }
}
