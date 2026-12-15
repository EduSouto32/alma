// Os dois passos que vêm depois de o adaptador escrever: registrar o trabalho (escopo e segredos) e rodar o check.
// Valem para a primeira rodada e para a correção pedida pela revisão.
import { registrarTrabalhoDaParte } from "../worktrees/registrarTrabalhoDaParte.mjs";
import { descreverFalhaDoCheck } from "./descreverFalhaDoCheck.mjs";
import { interrompida, mantida, mensagemDoCommitDaParte } from "./desfechosDaParte.mjs";
import { rodarCheck as rodarCheckPadrao } from "./rodarCheck.mjs";

/** @throws {import("../worktrees/erroDeParteForaDoEscopo.mjs").ErroDeParteForaDoEscopo} */
export function registrarTrabalho(dados) {
  const { parte, worktree } = dados;
  return registrarTrabalhoDaParte({ pasta: worktree.pasta, base: worktree.base, arquivos: parte.arquivos, mensagem: mensagemDoCommitDaParte(parte) });
}

/** @returns {Promise<import("./desfechosDaParte.mjs").DesfechoDaParte | null>} null se o check passou; `sha` é o commit já registrado, que a falha leva para o registro */
export async function conferirCheck(dados, log, sha) {
  const resultado = await (dados.rodarCheck ?? rodarCheckPadrao)({
    comando: dados.check, cwd: dados.worktree.pasta, log, prazoEmMs: dados.prazoDoCheckEmMs, sinal: dados.sinal,
  });
  if (resultado.abortado) return interrompida(dados, log);
  if (resultado.codigo !== 0 || resultado.prazoEsgotado) {
    return { ...mantida(dados, descreverFalhaDoCheck(resultado, log, dados.prazoDoCheckEmMs), "falhou"), log, ...(sha && { sha }) };
  }
  return null;
}
