// Builds the adapters a plan needs: Gemini through agy, the implementer and the tester through Claude, the reviewer,
// and the backup of each role (OpenCode or the implementer). The main one is required; the backup is optional.
// It only prepares what the plan uses: a read-only plan on Gemini does not need CLAUDE.md or a valid Claude agent.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { runOnAgy } from "./adapters/agy/runOnAgy.mjs";
import { createClaudeAdapter } from "./adapters/claude/createClaudeAdapter.mjs";
import { createClaudeReviewer } from "./adapters/claude/createClaudeReviewer.mjs";
import { ClaudeInvalidCheckError } from "./adapters/claude/claudeErrors.mjs";
import { OpencodeNotFoundError } from "./adapters/opencode/opencodeErrors.mjs";
import { findOpencode } from "./adapters/opencode/findOpencode.mjs";
import { runOnOpencode } from "./adapters/opencode/runOnOpencode.mjs";
import { readAgent } from "./agents/readAgent.mjs";
import { AdapterBuildError } from "./adapterBuildError.mjs";
import { ROLES } from "./plan/roles.mjs";
import { prepareClaudeStandard } from "./prepareClaudeStandard.mjs";

const SOUL_AGENTS_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CLAUDE_EXECUTORS = Object.freeze(["implementer", "tester"]);
const NO_CLEANUP = async () => {};

async function loadAgent(agentsDir, name) {
  const result = await readAgent(path.join(agentsDir, `${name}.md`));
  if (!result.valid) throw new AdapterBuildError(`agent "${name}" is invalid:\n${result.errors.map((e) => `- ${e}`).join("\n")}`);
  return result.agent;
}

const backupUnavailableNotice = (executor, error) => `backup ${executor} unavailable: ${error.message}`;

/** Only what the owner fixes on the machine or in the plan leaves the backup out; the rest propagates. */
function backupFailureNotice(executor, error) {
  if (error instanceof AdapterBuildError || error instanceof ClaudeInvalidCheckError) return backupUnavailableNotice(executor, error);
  throw error;
}

/**
 * @param {{
 *   plan: { check: string, parts: { role: string, review?: boolean }[] },
 *   soulAgentsFolder?: string, tempFolder?: string, locate?: typeof findOpencode
 * }} input
 * @returns {Promise<{ adapters: Record<string, Function>, reviewer: Function | undefined, warnings: string[], clean: () => Promise<void> }>}
 *   warnings says why each backup was left out; clean removes the standard's temporary folder, call it at the end of the execution
 * @throws {AdapterBuildError} if a main executor or the reviewer cannot be assembled
 */
export async function buildAdapters({ plan, soulAgentsFolder = SOUL_AGENTS_DIR, tempFolder, locate = findOpencode }) {
  const roles = plan.parts.map((part) => ROLES[part.role]);
  const mainExecutors = new Set(roles.map((role) => role.executor));
  const backups = new Set(roles.map((role) => role.backup).filter((backup) => backup !== null && !mainExecutors.has(backup)));
  const withReview = plan.parts.some((part) => part.review === true);
  const adapters = mainExecutors.has("gemini") ? { gemini: runOnAgy } : {};
  const warnings = [];
  if (backups.has("opencode")) {
    if (locate()) adapters.opencode = runOnOpencode;
    else warnings.push(backupUnavailableNotice("opencode", new OpencodeNotFoundError()));
  }
  const withoutClaude = { adapters, reviewer: undefined, warnings, clean: NO_CLEANUP };

  const claudeMainExecutors = CLAUDE_EXECUTORS.filter((name) => mainExecutors.has(name));
  const required = [...claudeMainExecutors, ...(withReview ? ["reviewer"] : [])];
  const agentsDir = path.join(soulAgentsFolder, "agents");
  const agents = {};
  for (const name of required) agents[name] = await loadAgent(agentsDir, name);
  if (backups.has("implementer")) {
    try {
      agents.implementer = await loadAgent(agentsDir, "implementer");
    } catch (error) {
      warnings.push(backupFailureNotice("implementer", error));
    }
  }
  if (Object.keys(agents).length === 0) return withoutClaude;

  let standard;
  try {
    standard = await prepareClaudeStandard({ soulAgentsFolder, tempFolder });
  } catch (error) {
    if (required.length > 0) throw error;
    warnings.push(backupFailureNotice("implementer", error));
    return withoutClaude;
  }
  const create = (name) => createClaudeAdapter({ agent: agents[name], check: plan.check, standardPath: standard.filePath });
  try {
    for (const name of claudeMainExecutors) adapters[name] = create(name);
    if (backups.has("implementer") && agents.implementer) {
      try {
        adapters.implementer = create("implementer");
      } catch (error) {
        warnings.push(backupFailureNotice("implementer", error));
      }
    }
    // Only the backup asked for the standard and it did not assemble: nobody else will read the temporary folder.
    if (required.length === 0 && !adapters.implementer) {
      await standard.remove();
      return withoutClaude;
    }
    const reviewer = withReview ? createClaudeReviewer({ agent: agents.reviewer, standardPath: standard.filePath }) : undefined;
    return { adapters, reviewer, warnings, clean: standard.remove };
  } catch (error) {
    await standard.remove();
    if (error instanceof ClaudeInvalidCheckError) throw new AdapterBuildError(error.message, { cause: error });
    throw error;
  }
}
