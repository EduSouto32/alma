// O check completo do plano rodado num worktree da integração, depois que todas as partes ficaram prontas.
import { createWorktree } from "../worktrees/createWorktree.mjs";
import { finalCheckLogPath } from "./logPaths.mjs";
import { describeCheckFailure } from "./describeCheckFailure.mjs";
import { firstFreeAttempt } from "../worktrees/firstFreeAttempt.mjs";
import { removeWithoutLoss } from "./removeWithoutLoss.mjs";
import { CHECK_TIMEOUT_MS, runCheck as rodarCheckPadrao } from "./runCheck.mjs";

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
export async function verifyIntegration({
  raizDoRepo, execucao, branchDaIntegracao, pastaTemporaria, pastaDaExecucao, check, idsDasPartes, filaDoGit,
  prazoEmMs = CHECK_TIMEOUT_MS, runCheck = rodarCheckPadrao, sinal,
}) {
  const log = finalCheckLogPath(pastaDaExecucao);
  const parte = idDoWorktreeDoCheck(idsDasPartes);
  let pasta = null;
  let tentativa = 1;
  try {
    tentativa = await firstFreeAttempt({ raizDoRepo, execucao, parte, pastaTemporaria });
    ({ pasta } = await createWorktree({ raizDoRepo, execucao, parte, pastaTemporaria, tentativa, base: branchDaIntegracao }));
    const resultado = await runCheck({ comando: check, cwd: pasta, log, prazoEmMs, sinal });
    if (resultado.abortado || resultado.codigo !== 0 || resultado.prazoEsgotado) {
      return { verde: false, log, motivo: describeCheckFailure(resultado, log, prazoEmMs), nota: `worktree do check final mantido em ${pasta}` };
    }
    const nota = await filaDoGit(() => removeWithoutLoss({ raizDoRepo, execucao, parte, pastaTemporaria, tentativa, base: branchDaIntegracao }));
    return { verde: true, log, motivo: null, nota };
  } catch (erro) {
    return { verde: false, log, motivo: `${erro.name}: ${erro.message}`, nota: pasta && `worktree do check final mantido em ${pasta}` };
  }
}
