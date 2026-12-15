// Claude adapter errors that agy does not have. Deadline, output, response, large prompt and log use the ones in ../shared/adapterErrors.mjs.
import { AdapterError } from "../shared/adapterErrors.mjs";

/** Claude answered with is_error: the JSON gives the reason in the subtype (error_max_turns, error_during_execution...). */
export class ClaudeFailureError extends AdapterError {
  constructor(subtype, log) {
    super(`claude exited with an error (${subtype}); log at ${log}`);
    this.subtype = subtype;
    this.registro = log;
  }
}

/** The check command does not fit a permission rule (parentheses or a line break would break it) or is empty. */
export class ClaudeInvalidCheckError extends AdapterError {
  constructor(check, reason) {
    super(`the check ${JSON.stringify(check)} cannot serve as a claude permission rule: ${reason}`);
    this.check = check;
  }
}
