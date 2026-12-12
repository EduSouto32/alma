// O candidato da promoção: a árvore do merge de HEAD com a integração, sem tocar na árvore do dono.
import { ErroDeConflitoNaJuncao } from "../worktrees/erroDeConflitoNaJuncao.mjs";
import { executarGit } from "../worktrees/executarGit.mjs";
import { mesclar } from "../worktrees/mesclar.mjs";
import { RecusaDaPromocao } from "./recusaDaPromocao.mjs";

const lerArvore = async (git, raizDoRepo, commit) => (await git(["rev-parse", "--verify", `${commit}^{tree}`], { cwd: raizDoRepo })).trim();

/**
 * @returns {Promise<{ arvore: string, arvoreDoHead: string, arvoreDaIntegracao: string }>}
 * @throws {RecusaDaPromocao} com os arquivos em conflito
 */
export async function montarCandidato({ raizDoRepo, branch, head, branchDaIntegracao, shaDaIntegracao, git = executarGit }) {
  let arvore;
  try {
    arvore = await mesclar(git, { raizDoRepo, integracao: head, parte: shaDaIntegracao, branchDaParte: branchDaIntegracao, branchDaIntegracao: branch });
  } catch (erro) {
    if (erro instanceof ErroDeConflitoNaJuncao) {
      throw new RecusaDaPromocao(`${branchDaIntegracao} conflita com ${branch} em: ${erro.arquivos.join(", ")}`, { cause: erro });
    }
    throw erro;
  }
  return { arvore, arvoreDoHead: await lerArvore(git, raizDoRepo, head), arvoreDaIntegracao: await lerArvore(git, raizDoRepo, shaDaIntegracao) };
}
