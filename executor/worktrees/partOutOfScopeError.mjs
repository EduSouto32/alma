// Expected error: the part touched a path that is not its own, a secret file, or created a symlink or nested repository.
import { WorktreeError } from "./worktreeError.mjs";

export class PartOutOfScopeError extends WorktreeError {
  /** @param {{ outOfScope: string[], secrets: string[], forbiddenModes?: string[] }} filePaths */
  constructor({ outOfScope, secrets, forbiddenModes = [] }) {
    const parts = [];
    if (outOfScope.length > 0) parts.push(`outside the part's files: ${outOfScope.join(", ")}`);
    if (secrets.length > 0) parts.push(`secret files: ${secrets.join(", ")}`);
    if (forbiddenModes.length > 0) parts.push(`symlink or nested repository: ${forbiddenModes.join(", ")}`);
    super(`the part changed paths it may not (${parts.join("; ")})`);
    this.name = "PartOutOfScopeError";
    this.outOfScope = outOfScope;
    this.secrets = secrets;
    this.forbiddenModes = forbiddenModes;
  }
}
