// OpenCode adapter's own errors. Deadline, output, response, large prompt and log use the ones in ../shared/adapterErrors.mjs.
import { AdapterError } from "../shared/adapterErrors.mjs";

/** OpenCode has no system sandbox and only runs roles that do not write. */
export class OpencodeWriteRoleError extends AdapterError {
  constructor(role) {
    super(`opencode only runs in read mode; the role "${role}" writes and was refused`);
    this.papel = role;
  }
}

/** The free quota ran out. Without this, OpenCode keeps retrying, silently, until the deadline. */
export class OpencodeFreeLimitError extends AdapterError {
  constructor(log) {
    super(`the free opencode quota ran out; log at ${log}`);
    this.registro = log;
  }
}

/** The OpenCode executable was not found on PATH. */
export class OpencodeNotFoundError extends AdapterError {
  constructor() {
    super("the opencode executable was not found on PATH");
  }
}
