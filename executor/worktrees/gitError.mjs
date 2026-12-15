// Unexpected error from a git call, with the command, the folder and the stderr in the message.

export class GitError extends Error {
  constructor(message, options) {
    super(message, options);
    this.name = "GitError";
  }
}
