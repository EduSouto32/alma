// Onde mora o worktree de uma parte e como se chama a branch dela. Função pura, sem tocar o disco.
import path from "node:path";
import { isInside } from "./compareFolders.mjs";
import { WorktreeError } from "./worktreeError.mjs";
import { BRANCH_PREFIX } from "./branchPrefix.mjs";

/** Forma aceita para o id da execução e da parte ao montar pasta e branch (o plano é mais estrito com o id da parte). */
export const VALID_ID = /^[a-z0-9][a-z0-9-]*$/;

function validarId(nome, valor) {
  if (typeof valor !== "string" || !VALID_ID.test(valor)) {
    throw new WorktreeError(`${nome} inválido (${JSON.stringify(valor)}): use só letras minúsculas, dígitos e "-", começando por letra ou dígito`);
  }
}

/**
 * A tentativa 1 mantém o nome da parte; da 2 em diante, pasta e branch ganham o sufixo `.<n>` (o "." não existe nos ids,
 * então nunca colide com outra parte). O worktree de uma tentativa anterior nunca é reaproveitado.
 * @param {{ raizDoRepo: string, execucao: string, parte: string, pastaTemporaria: string, tentativa?: number }} entrada
 * @returns {{ pasta: string, branch: string }}
 */
export function worktreeLocation({ raizDoRepo, execucao, parte, pastaTemporaria, tentativa = 1 }) {
  validarId("execucao", execucao);
  validarId("parte", parte);
  if (!Number.isInteger(tentativa) || tentativa < 1) {
    throw new WorktreeError(`tentativa inválida (${JSON.stringify(tentativa)}): use um inteiro a partir de 1`);
  }
  const nome = tentativa === 1 ? parte : `${parte}.${tentativa}`;
  if (typeof pastaTemporaria !== "string" || pastaTemporaria.trim() === "") {
    throw new WorktreeError("pastaTemporaria inválida: informe o caminho da pasta temporária do sistema");
  }
  const raiz = path.resolve(raizDoRepo);
  const pasta = path.join(path.dirname(raiz), `${path.basename(raiz)}.worktrees`, execucao, nome);
  if (isInside(pastaTemporaria, pasta)) {
    throw new WorktreeError(`a pasta ${pasta} fica dentro da pasta temporária ${pastaTemporaria}, que o sandbox libera para escrita`);
  }
  return { pasta, branch: `${BRANCH_PREFIX}${execucao}/${nome}` };
}
