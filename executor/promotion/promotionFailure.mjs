// Promotion failure after it started (red check, hook, commit, interruption, infrastructure): exit code 1.
// `stash` is the SHA of the state saved before undoing, when there was something to save.
// `arvoreSuja` says the owner's tree may have promotion changes that were not undone.

export class PromotionFailure extends Error {
  /** @param {string} message  @param {{ stash?: string | null, arvoreSuja?: boolean, interrompida?: boolean, cause?: unknown }} [options] */
  constructor(message, { stash = null, arvoreSuja = false, interrompida = false, cause } = {}) {
    super(message, { cause });
    this.name = "PromotionFailure";
    this.stash = stash;
    this.arvoreSuja = arvoreSuja;
    this.interrompida = interrompida;
  }
}
