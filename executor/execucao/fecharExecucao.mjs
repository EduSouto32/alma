// O fim de toda execução, nova ou retomada: grava a situação final no registro.
import { resolverBase } from "../worktrees/resolverBase.mjs";
import { situacaoDaExecucao } from "./situacaoDaExecucao.mjs";

export const MOTIVO_DA_INTERRUPCAO = "interrompida por sinal";

/**
 * Parte que ficou "rodando" porque o desfecho não pôde ser gravado vira falhou; depois grava a situação final.
 * Se nem isso for possível, o erro sobe: não há mais onde registrar.
 */
export async function fecharExecucao({
  id, pastaDaExecucao, branchDaIntegracao, shaDaBase, escritor, raizDoRepo, paradaPelaCota, checkFinal, erroDeInfra, notas, interrompida, agora,
}) {
  const semRepeticao = [...new Set(notas)];
  try {
    for (const parte of escritor.registro().partes.filter((item) => item.estado === "rodando")) {
      await escritor.mudarParte(parte.id, "falhou", {
        resumo: interrompida && !erroDeInfra ? "interrompida" : "erro de infraestrutura: o desfecho da parte não pôde ser gravado",
      });
    }
    const { situacao, codigo } = situacaoDaExecucao({
      paradaPelaCota, interrompida, erroDeInfra: erroDeInfra !== null,
      estados: escritor.registro().partes.map((parte) => parte.estado), checkFinal,
    });
    const motivo = erroDeInfra ? `erro de infraestrutura: ${erroDeInfra.message}` : interrompida ? MOTIVO_DA_INTERRUPCAO : null;
    const sha = await shaDaIntegracao(raizDoRepo, branchDaIntegracao);
    await escritor.acrescentar({
      integracao: branchDaIntegracao && { branch: branchDaIntegracao, base: shaDaBase, sha },
      situacao, motivo, checkFinal, notas: semRepeticao, fim: agora().toISOString(),
    });
    return { id, pastaDaExecucao, branchDaIntegracao, situacao, codigo, motivo, notas: semRepeticao };
  } catch (erro) {
    throw new Error(`não deu para fechar o registro da execução ${id}: ${erro.message}`, { cause: erro });
  }
}

/** Se não der para ler o sha, fica null em vez de impedir o fechamento; sem ele, o promover recusa a execução. */
async function shaDaIntegracao(raizDoRepo, branch) {
  if (branch === null) return null;
  try {
    return await resolverBase({ raizDoRepo, base: branch });
  } catch {
    return null;
  }
}
