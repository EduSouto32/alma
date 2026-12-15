// Expected error in the life cycle and record of an execution (id, state transition or read/write).

export class ExecutionError extends Error {
  /**
   * @param {string} message
   * @param {ErrorOptions} [options]
   */
  constructor(message, options) {
    super(message, options);
    this.name = "ExecutionError";
  }
}
