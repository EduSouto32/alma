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
  if (!result.valido) throw new AdapterBuildError(`agent "${name}" is invalid:\n${result.erros.map((e) => `- ${e}`).join("\n")}`);
  return result.agente;
}

const backupUnavailableNotice = (executor, error) => `backup ${executor} unavailable: ${error.message}`;

/** Only what the owner fixes on the machine or in the plan leaves the backup out; the rest propagates. */
function backupFailureNotice(executor, error) {
  if (error instanceof AdapterBuildError || error instanceof ClaudeInvalidCheckError) return backupUnavailableNotice(executor, error);
  throw error;
}

/**
 * @param {{
 *   plano: { check: string, partes: { papel: string, revisar?: boolean }[] },
 *   pastaDaAlma?: string, pastaTemporaria?: string, localizar?: typeof findOpencode
 * }} entrada
 * @returns {Promise<{ adaptadores: Record<string, Function>, reviewer: Function | undefined, avisos: string[], limpar: () => Promise<void> }>}
 *   avisos says why each backup was left out; limpar removes the standard's temporary folder, call it at the end of the execution
 * @throws {AdapterBuildError} if a main executor or the reviewer cannot be assembled
 */
export async function buildAdapters({ plano, pastaDaAlma = SOUL_AGENTS_DIR, pastaTemporaria, localizar = findOpencode }) {
  const roles = plano.partes.map((part) => ROLES[part.papel]);
  const mainExecutors = new Set(roles.map((role) => role.executor));
  const backups = new Set(roles.map((role) => role.reserva).filter((backup) => backup !== null && !mainExecutors.has(backup)));
  const withReview = plano.partes.some((part) => part.revisar === true);
  const adaptadores = mainExecutors.has("gemini") ? { gemini: runOnAgy } : {};
  const avisos = [];
  if (backups.has("opencode")) {
    if (localizar()) adaptadores.opencode = runOnOpencode;
    else avisos.push(backupUnavailableNotice("opencode", new OpencodeNotFoundError()));
  }
  const withoutClaude = { adaptadores, reviewer: undefined, avisos, limpar: NO_CLEANUP };

  const claudeMainExecutors = CLAUDE_EXECUTORS.filter((name) => mainExecutors.has(name));
  const required = [...claudeMainExecutors, ...(withReview ? ["reviewer"] : [])];
  const agentsDir = path.join(pastaDaAlma, "agents");
  const agents = {};
  for (const name of required) agents[name] = await loadAgent(agentsDir, name);
  if (backups.has("implementer")) {
    try {
      agents.implementer = await loadAgent(agentsDir, "implementer");
    } catch (error) {
      avisos.push(backupFailureNotice("implementer", error));
    }
  }
  if (Object.keys(agents).length === 0) return withoutClaude;

  let standard;
  try {
    standard = await prepareClaudeStandard({ pastaDaAlma, pastaTemporaria });
  } catch (error) {
    if (required.length > 0) throw error;
    avisos.push(backupFailureNotice("implementer", error));
    return withoutClaude;
  }
  const create = (name) => createClaudeAdapter({ agente: agents[name], check: plano.check, caminhoDoPadrao: standard.caminho });
  try {
    for (const name of claudeMainExecutors) adaptadores[name] = create(name);
    if (backups.has("implementer") && agents.implementer) {
      try {
        adaptadores.implementer = create("implementer");
      } catch (error) {
        avisos.push(backupFailureNotice("implementer", error));
      }
    }
    // Only the backup asked for the standard and it did not assemble: nobody else will read the temporary folder.
    if (required.length === 0 && !adaptadores.implementer) {
      await standard.remover();
      return withoutClaude;
    }
    const reviewer = withReview ? createClaudeReviewer({ agente: agents.reviewer, caminhoDoPadrao: standard.caminho }) : undefined;
    return { adaptadores, reviewer, avisos, limpar: standard.remover };
  } catch (error) {
    await standard.remover();
    if (error instanceof ClaudeInvalidCheckError) throw new AdapterBuildError(error.message, { cause: error });
    throw error;
  }
}
