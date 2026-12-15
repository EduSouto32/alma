// The end of every execution, new or resumed: writes the final situation to the record.
import { resolveBase } from "../worktrees/resolveBase.mjs";
import { executionStatus } from "./executionStatus.mjs";

export const INTERRUPTION_REASON = "interrupted by signal";

/**
 * A part left "rodando" because its outcome could not be saved becomes falhou; then writes the final situation.
 * If even that is not possible, the error propagates: there is no record left to write to.
 */
export async function closeExecution({
  id, pastaDaExecucao, branchDaIntegracao, shaDaBase, escritor, raizDoRepo, paradaPelaCota, checkFinal, erroDeInfra, notas, interrompida, agora,
}) {
  const uniqueNotes = [...new Set(notas)];
  try {
    for (const parte of escritor.registro().partes.filter((item) => item.estado === "rodando")) {
      await escritor.mudarParte(parte.id, "falhou", {
        resumo: interrompida && !erroDeInfra ? "interrupted" : "infrastructure error: the part's outcome could not be saved",
      });
    }
    const { situacao, codigo } = executionStatus({
      paradaPelaCota, interrompida, erroDeInfra: erroDeInfra !== null,
      estados: escritor.registro().partes.map((parte) => parte.estado), checkFinal,
    });
    const motivo = erroDeInfra ? `infrastructure error: ${erroDeInfra.message}` : interrompida ? INTERRUPTION_REASON : null;
    const sha = await integrationSha(raizDoRepo, branchDaIntegracao);
    await escritor.acrescentar({
      integracao: branchDaIntegracao && { branch: branchDaIntegracao, base: shaDaBase, sha },
      situacao, motivo, checkFinal, notas: uniqueNotes, fim: agora().toISOString(),
    });
    return { id, pastaDaExecucao, branchDaIntegracao, situacao, codigo, motivo, notas: uniqueNotes };
  } catch (error) {
    throw new Error(`could not close the record of execution ${id}: ${error.message}`, { cause: error });
  }
}

/** If the sha cannot be read, it stays null instead of blocking the close; without it, promote refuses the execution. */
async function integrationSha(raizDoRepo, branch) {
  if (branch === null) return null;
  try {
    return await resolveBase({ raizDoRepo, base: branch });
  } catch {
    return null;
  }
}
