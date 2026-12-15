// The two steps that come after the adapter writes: record the work (scope and secrets) and run the check.
// They apply to the first round and to the fix requested by the review.
import { recordPartWork } from "../worktrees/recordPartWork.mjs";
import { describeCheckFailure } from "./describeCheckFailure.mjs";
import { interrompida, mantida, partCommitMessage } from "./partOutcomes.mjs";
import { runCheck as rodarCheckPadrao } from "./runCheck.mjs";

/** @throws {import("../worktrees/partOutOfScopeError.mjs").PartOutOfScopeError} */
export function recordWork(dados) {
  const { parte, worktree } = dados;
  return recordPartWork({ pasta: worktree.pasta, base: worktree.base, arquivos: parte.arquivos, mensagem: partCommitMessage(parte) });
}

/** @returns {Promise<import("./partOutcomes.mjs").DesfechoDaParte | null>} null if the check passed; `sha` is the commit already recorded, which the failure carries into the record */
export async function verifyCheck(dados, log, sha) {
  const result = await (dados.runCheck ?? rodarCheckPadrao)({
    comando: dados.check, cwd: dados.worktree.pasta, log, prazoEmMs: dados.prazoDoCheckEmMs, sinal: dados.sinal,
  });
  if (result.abortado) return interrompida(dados, log);
  if (result.codigo !== 0 || result.prazoEsgotado) {
    return { ...mantida(dados, describeCheckFailure(result, log, dados.prazoDoCheckEmMs), "falhou"), log, ...(sha && { sha }) };
  }
  return null;
}
