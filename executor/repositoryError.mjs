// Expected error: the working directory is not a usable git repository.

export class RepositoryError extends Error {
  /**
   * @param {string} message
   * @param {ErrorOptions} [options]
   */
  constructor(message, options) {
    super(message, options);
    this.name = "RepositoryError";
  }
}
