// Roda o check do plano sobre o candidato, num worktree próprio. Vermelho mantém o worktree e lança.
import { descreverFalhaDoCheck } from "../execution/descreverFalhaDoCheck.mjs";
import { PRAZO_DO_CHECK_EM_MS, rodarCheck as rodarCheckPadrao } from "../execution/rodarCheck.mjs";
import { criarWorktree } from "../worktrees/criarWorktree.mjs";
import { IDENTIDADE_DA_ALMA } from "../worktrees/identidadeDaAlma.mjs";
import { executarGit, PRAZO_LONGO_EM_MS } from "../worktrees/executarGit.mjs";
import { primeiraTentativaLivre } from "../worktrees/primeiraTentativaLivre.mjs";
import { FalhaDaPromocao } from "./falhaDaPromocao.mjs";

/** Um id que o plano não usa, para o worktree do check não bater com o de nenhuma parte. */
function idDoWorktreeDoCheck(idsDasPartes) {
  let id = "check-promocao";
  while (idsDasPartes.includes(id)) id += "-x";
  return id;
}

/** O candidato é descartável (a árvore dele vai para o commit real): sai o worktree limpo e a branch temporária. Nunca lança. */
async function removerWorktreeDoCheck({ raizDoRepo, pasta, branch, candidato, git }) {
  try {
    await git(["worktree", "remove", pasta], { cwd: raizDoRepo, prazoEmMs: PRAZO_LONGO_EM_MS });
    await git(["update-ref", "-d", `refs/heads/${branch}`, candidato], { cwd: raizDoRepo });
    return null;
  } catch (erro) {
    return `worktree do check mantido em ${pasta}: ${erro.message}`;
  }
}

/**
 * @returns {Promise<{ nota: string | null }>}
 * @throws {FalhaDaPromocao} check vermelho ou erro ao montar o worktree
 */
export async function verificarCandidato({
  raizDoRepo, execucao, head, arvore, check, pastaTemporaria, log, idsDasPartes,
  prazoEmMs = PRAZO_DO_CHECK_EM_MS, sinal, rodarCheck = rodarCheckPadrao, git = executarGit,
}) {
  const parte = idDoWorktreeDoCheck(idsDasPartes);
  const candidato = (await git([...IDENTIDADE_DA_ALMA, "commit-tree", arvore, "-p", head, "-m", `candidato da promoção de ${execucao}`], { cwd: raizDoRepo })).trim();
  let pasta = null;
  let branch = null;
  try {
    const tentativa = await primeiraTentativaLivre({ raizDoRepo, execucao, parte, pastaTemporaria });
    ({ pasta, branch } = await criarWorktree({ raizDoRepo, execucao, parte, pastaTemporaria, tentativa, base: candidato }));
    const resultado = await rodarCheck({ comando: check, cwd: pasta, log, prazoEmMs, sinal });
    if (resultado.abortado || resultado.codigo !== 0 || resultado.prazoEsgotado) {
      throw new FalhaDaPromocao(`${descreverFalhaDoCheck(resultado, log, prazoEmMs)}; worktree do check mantido em ${pasta}`, { interrompida: resultado.abortado === true });
    }
  } catch (erro) {
    if (erro instanceof FalhaDaPromocao) throw erro;
    throw new FalhaDaPromocao(`não deu para rodar o check do candidato${pasta ? ` (worktree em ${pasta})` : ""}: ${erro.message}`, { cause: erro });
  }
  return { nota: await removerWorktreeDoCheck({ raizDoRepo, pasta, branch, candidato, git }) };
}
