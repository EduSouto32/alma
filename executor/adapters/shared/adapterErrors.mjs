// Typed errors for the CLI adapters (agy, claude). The CLI name goes into the text; the caller decides by type.

export class AdapterError extends Error {
  constructor(message, options) {
    super(message, options);
    this.name = new.target.name;
    /** @type {string[]} filled by the adapter when reading */
    this.unrequestedFiles = [];
  }
}

/** The CLI did not finish in time and its process tree was killed. */
export class AdapterTimeoutError extends AdapterError {
  constructor(cli, deadlineInMs, log) {
    super(`the ${cli} exceeded the time limit of ${deadlineInMs} ms and was stopped; log at ${log}`);
    this.cli = cli;
    this.prazoEmMs = deadlineInMs;
    this.registro = log;
  }
}

/** The CLI exited with a non-zero code. */
export class AdapterOutputError extends AdapterError {
  constructor(cli, code, log) {
    super(`the ${cli} exited with code ${code}; log at ${log}`);
    this.cli = cli;
    this.codigo = code;
    this.registro = log;
  }
}

/** The output is not the expected JSON, or has no structured_output in the schema format. */
export class AdapterResponseError extends AdapterError {
  constructor(cli, reason, log) {
    super(`invalid response from the ${cli}: ${reason}; log at ${log}`);
    this.cli = cli;
    this.motivo = reason;
    this.registro = log;
  }
}

/** The assembled command line goes past the system's safe limit. */
export class AdapterPromptTooLargeError extends AdapterError {
  constructor(cli, size, cap) {
    super(`the ${cli} command line would have ${size} characters and the limit is ${cap}; shorten the task or split the part`);
    this.cli = cli;
    this.tamanho = size;
    this.teto = cap;
  }
}

/** The record (or the schema next to it) would be inside the part's folder, where the agent reads and writes and where it shows in the diff. */
export class AdapterRecordInsideFolderError extends AdapterError {
  constructor(cli, log, folder) {
    super(`the record ${log} must be outside the part folder ${folder}`);
    this.cli = cli;
    this.registro = log;
    this.pasta = folder;
  }
}
