// Onde mora o worktree de uma parte e como se chama a branch dela. Função pura, sem tocar o disco.
import path from "node:path";
import { estaDentro } from "./compararPastas.mjs";
import { ErroDeWorktree } from "./erroDeWorktree.mjs";
import { PREFIXO_DA_BRANCH } from "./prefixoDaBranch.mjs";

/** Forma aceita para o id da execução e da parte ao montar pasta e branch (o plano é mais estrito com o id da parte). */
export const ID_VALIDO = /^[a-z0-9][a-z0-9-]*$/;

function validarId(nome, valor) {
  if (typeof valor !== "string" || !ID_VALIDO.test(valor)) {
    throw new ErroDeWorktree(`${nome} inválido (${JSON.stringify(valor)}): use só letras minúsculas, dígitos e "-", começando por letra ou dígito`);
  }
}

/**
 * @param {{ raizDoRepo: string, execucao: string, parte: string, pastaTemporaria: string }} entrada
 * @returns {{ pasta: string, branch: string }}
 */
export function localDoWorktree({ raizDoRepo, execucao, parte, pastaTemporaria }) {
  validarId("execucao", execucao);
  validarId("parte", parte);
  if (typeof pastaTemporaria !== "string" || pastaTemporaria.trim() === "") {
    throw new ErroDeWorktree("pastaTemporaria inválida: informe o caminho da pasta temporária do sistema");
  }
  const raiz = path.resolve(raizDoRepo);
  const pasta = path.join(path.dirname(raiz), `${path.basename(raiz)}.worktrees`, execucao, parte);
  if (estaDentro(pastaTemporaria, pasta)) {
    throw new ErroDeWorktree(`a pasta ${pasta} fica dentro da pasta temporária ${pastaTemporaria}, que o sandbox libera para escrita`);
  }
  return { pasta, branch: `${PREFIXO_DA_BRANCH}${execucao}/${parte}` };
}
