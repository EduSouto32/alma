// O nome da branch de integração de uma execução. Função pura.
//
// Fica dentro de alma/<execucao>/ (o git não aceita as refs alma/x e alma/x/y juntas). O "_" no começo
// nunca casa com o id de uma parte (o plano exige ^[a-z0-9]+(-[a-z0-9]+)*$), então não colide com nenhuma.
import { ErroDeWorktree } from "./erroDeWorktree.mjs";
import { ID_VALIDO } from "./localDoWorktree.mjs";
import { PREFIXO_DA_BRANCH } from "./prefixoDaBranch.mjs";

export const NOME_DA_INTEGRACAO = "_integracao";

export function nomeDaBranchDeIntegracao(execucao) {
  if (typeof execucao !== "string" || !ID_VALIDO.test(execucao)) {
    throw new ErroDeWorktree(`execucao inválida (${JSON.stringify(execucao)}): use só letras minúsculas, dígitos e "-", começando por letra ou dígito`);
  }
  return `${PREFIXO_DA_BRANCH}${execucao}/${NOME_DA_INTEGRACAO}`;
}
