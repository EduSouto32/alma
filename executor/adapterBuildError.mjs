// Building the adapters failed for something the user can fix (invalid agent, missing CLAUDE.md, a check that does not work).

export class AdapterBuildError extends Error {
  constructor(message, options) {
    super(message, options);
    this.name = "AdapterBuildError";
  }
}
