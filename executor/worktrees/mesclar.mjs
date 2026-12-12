// Mescla dois commits sem checkout (merge-tree) e devolve a árvore do resultado. Conflito vira ErroDeConflitoNaJuncao.
import { ErroDeConflitoNaJuncao } from "./erroDeConflitoNaJuncao.mjs";
import { ErroDoGit } from "./erroDoGit.mjs";
import { executarGit } from "./executarGit.mjs";

const SAIDA_DE_CONFLITO = 1;

/**
 * `branchDaParte` e `branchDaIntegracao` só nomeiam os lados na mensagem do conflito.
 * @param {typeof executarGit} git
 * @param {{ raizDoRepo: string, integracao: string, parte: string, branchDaParte: string, branchDaIntegracao: string }} dados `integracao` e `parte` são commits
 * @returns {Promise<string>} o tree do merge
 * @throws {ErroDeConflitoNaJuncao}
 */
export async function mesclar(git, { raizDoRepo, integracao, parte, branchDaParte, branchDaIntegracao }) {
  try {
    const saida = await git(["merge-tree", "--write-tree", "--name-only", "--no-messages", "-z", integracao, parte], { cwd: raizDoRepo });
    return saida.split("\0")[0];
  } catch (erro) {
    if (!(erro instanceof ErroDoGit) || erro.cause?.code !== SAIDA_DE_CONFLITO) throw erro;
    const [, ...arquivos] = String(erro.cause.stdout ?? "").split("\0").filter((campo) => campo !== "");
    throw new ErroDeConflitoNaJuncao({ branchDaParte, branchDaIntegracao, arquivos });
  }
}
