// O commit da promoção, na árvore do dono, onde os hooks dele rodam de verdade (nunca --no-verify).
// read-tree -m -u HEAD <árvore> leva índice e arquivos até o candidato; qualquer falha desfaz via undoPromotion,
// menos quando a morte do git (prazo, interrupção) não foi confirmada: aí nada é desfeito, porque pode haver hook vivo.
import { runGit } from "../worktrees/runGit.mjs";
import { filesThatWouldBeOverwritten } from "./filesThatWouldBeOverwritten.mjs";
import { checkOwnerTree } from "./checkOwnerTree.mjs";
import { undoPromotion } from "./undoPromotion.mjs";
import { PromotionFailure } from "./promotionFailure.mjs";
import { PromotionRejection } from "./promotionRejection.mjs";
import { runOwnerGit as rodarGitDoDonoPadrao } from "./runOwnerGit.mjs";

const DICA_DO_BLOQUEIO = "se o git reclamar de .git/index.lock e nenhum git estiver rodando, apague esse arquivo";

async function falhaComDesfazer({ git, raizDoRepo, headConferido, execucao, motivo, cause, interrompida = false }) {
  try {
    const { desfeito, stash, nota } = await undoPromotion({ raizDoRepo, headConferido, mensagemDoStash: `soul-agents: estado antes de desfazer a promoção de ${execucao}`, git });
    return new PromotionFailure(`${motivo}; ${nota}`, { stash, arvoreSuja: !desfeito, interrompida, cause });
  } catch (erro) {
    return new PromotionFailure(
      `${motivo}; e desfazer falhou (${erro.message})${erro.stash ? `; o estado está no stash ${erro.stash}` : ""}; confira a árvore à mão (${DICA_DO_BLOQUEIO})`,
      { stash: erro.stash ?? null, arvoreSuja: true, interrompida, cause },
    );
  }
}

/**
 * @param {{ aoComecar?: () => Promise<void> }} dados `aoComecar` roda logo antes do read-tree (é onde o registro marca a promoção em andamento)
 * @returns {Promise<{ sha: string, arvore: string }>} o commit feito e a árvore dele (um hook pode tê-la mudado)
 * @throws {PromotionRejection} HEAD ou status mudaram desde a conferência, ou um arquivo não rastreado seria sobrescrito: nada foi tocado
 * @throws {PromotionFailure} interrupção, hook, commit ou infraestrutura; já desfeito quando seguro (`arvoreSuja` diz quando não)
 */
export async function commitInOwnerTree({
  raizDoRepo, branch, headConferido, arvore, arquivoDaMensagem, log, execucao, prazoEmMs, sinal, aoComecar = async () => {},
  git = runGit, runOwnerGit = rodarGitDoDonoPadrao,
}) {
  const agora = await checkOwnerTree({ raizDoRepo, branch, git });
  if (agora !== headConferido) throw new PromotionRejection(`o HEAD de ${branch} mudou de ${headConferido} para ${agora} durante a promoção; nada foi alterado`);
  const sobrescritos = await filesThatWouldBeOverwritten({ raizDoRepo, head: headConferido, arvore, git });
  if (sobrescritos.length > 0) {
    throw new PromotionRejection(`a promoção sobrescreveria arquivos que existem aqui sem estar rastreados (talvez ignorados pelo .gitignore); mova-os antes de promover:\n${sobrescritos.join("\n")}`);
  }
  if (sinal?.aborted) throw new PromotionFailure("interrompida antes de tocar na árvore; nada foi alterado", { interrompida: true });

  await aoComecar();
  try {
    await git(["read-tree", "-m", "-u", headConferido, arvore], { cwd: raizDoRepo });
  } catch (erro) {
    throw await falhaComDesfazer({ git, raizDoRepo, headConferido, execucao, motivo: `read-tree falhou: ${erro.message}`, cause: erro });
  }
  let resultado;
  try {
    resultado = await runOwnerGit(["commit", "-F", arquivoDaMensagem], { cwd: raizDoRepo, log, prazoEmMs, sinal });
  } catch (erro) {
    throw await falhaComDesfazer({ git, raizDoRepo, headConferido, execucao, motivo: `o git commit não pôde rodar: ${erro.message}`, cause: erro });
  }
  const interrompida = resultado.abortado === true;
  if (resultado.mortoConfirmado === false) {
    throw new PromotionFailure(
      `${interrompida ? "interrompida" : "o git commit passou do prazo"}, e a morte do git e dos hooks não foi confirmada: pode haver hook vivo mexendo na árvore. `
      + `Nada foi desfeito: o estado da promoção ficou na árvore de ${raizDoRepo}, e pode sobrar .git/index.lock. `
      + `Confira os processos, depois veja \`git status\` (${DICA_DO_BLOQUEIO}); log em ${log}`,
      { arvoreSuja: true, interrompida },
    );
  }
  if (resultado.codigo !== 0) {
    const por = interrompida ? "foi interrompido" : resultado.prazoEsgotado ? "passou do prazo e foi encerrado" : `terminou com código ${resultado.codigo} (hook recusou ou o commit falhou)`;
    throw await falhaComDesfazer({ git, raizDoRepo, headConferido, execucao, motivo: `o git commit ${por}; log em ${log}`, interrompida });
  }

  const sha = (await git(["rev-parse", "--verify", "HEAD^{commit}"], { cwd: raizDoRepo })).trim();
  const pai = (await git(["rev-parse", "--verify", `${sha}^`], { cwd: raizDoRepo })).trim();
  if (pai !== headConferido) {
    throw new PromotionFailure(`o commit ${sha} não vem de ${headConferido} (um hook mexeu no histórico?); nada foi desfeito, confira a árvore à mão`, { arvoreSuja: true });
  }
  return { sha, arvore: (await git(["rev-parse", "--verify", `${sha}^{tree}`], { cwd: raizDoRepo })).trim() };
}
