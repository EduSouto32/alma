// The name of an execution's integration branch. Pure function.
//
// It lives inside soul-agents/<execucao>/ (git does not accept the refs soul-agents/x and soul-agents/x/y together). The "_" at the start
// never matches a part id (the plan requires ^[a-z0-9]+(-[a-z0-9]+)*$), so it does not collide with any.
import { WorktreeError } from "./worktreeError.mjs";
import { VALID_ID } from "./worktreeLocation.mjs";
import { BRANCH_PREFIX } from "./branchPrefix.mjs";

export const INTEGRATION_NAME = "_integracao";

export function integrationBranchName(execucao) {
  if (typeof execucao !== "string" || !VALID_ID.test(execucao)) {
    throw new WorktreeError(`execucao is invalid (${JSON.stringify(execucao)}): use only lowercase letters, digits and "-", starting with a letter or digit`);
  }
  return `${BRANCH_PREFIX}${execucao}/${INTEGRATION_NAME}`;
}
