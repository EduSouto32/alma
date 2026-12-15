// O check completo do plano rodado num worktree da integração, depois que todas as partes ficaram prontas.
import { criarWorktree } from "../worktrees/criarWorktree.mjs";
import { caminhoDoLogDoCheckFinal } from "./caminhosDosLogs.mjs";
import { descreverFalhaDoCheck } from "./descreverFalhaDoCheck.mjs";
import { primeiraTentativaLivre } from "../worktrees/primeiraTentativaLivre.mjs";
import { removerSemPerder } from "./removerSemPerder.mjs";
import { PRAZO_DO_CHECK_EM_MS, rodarCheck as rodarCheckPadrao } from "./rodarCheck.mjs";

/** Um id que o plano não usa, para o worktree do check não bater com o de nenhuma parte. */
function idDoWorktreeDoCheck(idsDasPartes) {
  let id = "check-final";
  while (idsDasPartes.includes(id)) id += "-x";
  return id;
}

/**
 * Nunca lança: o resultado, inclusive o erro, volta para o registro. `nota` diz o que o dono precisa ver (worktree mantido e o que sobrou).
 * @returns {Promise<{ verde: boolean, log: string, motivo: string | null, nota: string | null }>}
 */
export async function verificarIntegracao({
  raizDoRepo, execucao, branchDaIntegracao, pastaTemporaria, pastaDaExecucao, check, idsDasPartes, filaDoGit,
  prazoEmMs = PRAZO_DO_CHECK_EM_MS, rodarCheck = rodarCheckPadrao, sinal,
}) {
  const log = caminhoDoLogDoCheckFinal(pastaDaExecucao);
  const parte = idDoWorktreeDoCheck(idsDasPartes);
  let pasta = null;
  let tentativa = 1;
  try {
    tentativa = await primeiraTentativaLivre({ raizDoRepo, execucao, parte, pastaTemporaria });
    ({ pasta } = await criarWorktree({ raizDoRepo, execucao, parte, pastaTemporaria, tentativa, base: branchDaIntegracao }));
    const resultado = await rodarCheck({ comando: check, cwd: pasta, log, prazoEmMs, sinal });
    if (resultado.abortado || resultado.codigo !== 0 || resultado.prazoEsgotado) {
      return { verde: false, log, motivo: descreverFalhaDoCheck(resultado, log, prazoEmMs), nota: `worktree do check final mantido em ${pasta}` };
    }
    const nota = await filaDoGit(() => removerSemPerder({ raizDoRepo, execucao, parte, pastaTemporaria, tentativa, base: branchDaIntegracao }));
    return { verde: true, log, motivo: null, nota };
  } catch (erro) {
    return { verde: false, log, motivo: `${erro.name}: ${erro.message}`, nota: pasta && `worktree do check final mantido em ${pasta}` };
  }
}
