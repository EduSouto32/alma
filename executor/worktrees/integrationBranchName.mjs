// O nome da branch de integração de uma execução. Função pura.
//
// Fica dentro de soul-agents/<execucao>/ (o git não aceita as refs soul-agents/x e soul-agents/x/y juntas). O "_" no começo
// nunca casa com o id de uma parte (o plano exige ^[a-z0-9]+(-[a-z0-9]+)*$), então não colide com nenhuma.
import { WorktreeError } from "./worktreeError.mjs";
import { VALID_ID } from "./worktreeLocation.mjs";
import { BRANCH_PREFIX } from "./branchPrefix.mjs";

export const INTEGRATION_NAME = "_integracao";

export function integrationBranchName(execucao) {
  if (typeof execucao !== "string" || !VALID_ID.test(execucao)) {
    throw new WorktreeError(`execucao inválida (${JSON.stringify(execucao)}): use só letras minúsculas, dígitos e "-", começando por letra ou dígito`);
  }
  return `${BRANCH_PREFIX}${execucao}/${INTEGRATION_NAME}`;
}
