// Os dois passos que vêm depois de o adaptador escrever: registrar o trabalho (escopo e segredos) e rodar o check.
// Valem para a primeira rodada e para a correção pedida pela revisão.
import { recordPartWork } from "../worktrees/recordPartWork.mjs";
import { describeCheckFailure } from "./describeCheckFailure.mjs";
import { interrompida, mantida, partCommitMessage } from "./partOutcomes.mjs";
import { runCheck as rodarCheckPadrao } from "./runCheck.mjs";

/** @throws {import("../worktrees/partOutOfScopeError.mjs").PartOutOfScopeError} */
export function recordWork(dados) {
  const { parte, worktree } = dados;
  return recordPartWork({ pasta: worktree.pasta, base: worktree.base, arquivos: parte.arquivos, mensagem: partCommitMessage(parte) });
}

/** @returns {Promise<import("./partOutcomes.mjs").DesfechoDaParte | null>} null se o check passou; `sha` é o commit já registrado, que a falha leva para o registro */
export async function verifyCheck(dados, log, sha) {
  const resultado = await (dados.runCheck ?? rodarCheckPadrao)({
    comando: dados.check, cwd: dados.worktree.pasta, log, prazoEmMs: dados.prazoDoCheckEmMs, sinal: dados.sinal,
  });
  if (resultado.abortado) return interrompida(dados, log);
  if (resultado.codigo !== 0 || resultado.prazoEsgotado) {
    return { ...mantida(dados, describeCheckFailure(resultado, log, dados.prazoDoCheckEmMs), "falhou"), log, ...(sha && { sha }) };
  }
  return null;
}
