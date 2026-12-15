/** The call was refused before any AI ran: wrong usage, an improper folder, or material that may not leave. */
export class CallError extends Error {
  constructor(message, options) {
    super(message, options);
    this.name = new.target.name;
  }
}
