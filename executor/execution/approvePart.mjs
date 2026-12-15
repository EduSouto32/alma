// A aprovação à mão de uma parte em aguardando-revisao: junta na integração exatamente o commit que o registro guarda
// (o que passou no check) e marca a parte pronta. Não roda outras partes nem o check final: isso é da retomada.
import { MergeConflictError } from "../worktrees/mergeConflictError.mjs";
import { withLockedExecution } from "./withLockedExecution.mjs";
import { ExecutionError } from "./executionError.mjs";
import { mergeAndComplete } from "./partOutcomes.mjs";
import { createRecordWriter } from "./recordWriter.mjs";
import { createSerialQueue } from "./serialQueue.mjs";
import { readRecord } from "./readRecord.mjs";
import { updatePartState } from "./executionRecord.mjs";
import { executionLocation } from "./executionLocation.mjs";

const RESUMO_DA_APROVACAO = "aprovada à mão";

/**
 * @param {{ raizDoRepo: string, pastaTemporaria: string, executionsFolder: string, execucao: string, parte: string,
 *           agora?: () => Date, gravar?: Function, avisar?: (linha: string) => void }} dados
 * @returns {Promise<{ aprovada: true, nota: string | null } | { aprovada: false, motivo: string }>}
 *   aprovada false: nada foi juntado e a parte continua aguardando-revisao
 * @throws {ExecutionError} a execução ou a parte não existe, a parte não está aguardando a revisão ou a execução está em andamento
 */
export async function approvePart({ raizDoRepo, pastaTemporaria, executionsFolder, execucao, parte: idDaParte, agora = () => new Date(), gravar, avisar }) {
  const pastaDaExecucao = executionLocation(executionsFolder, execucao);
  return withLockedExecution(pastaDaExecucao, async () => {
    const registro = await readRecord(pastaDaExecucao);
    const parte = registro.partes.find((item) => item.id === idDaParte);
    if (!parte) throw new ExecutionError(`a parte ${JSON.stringify(idDaParte)} não existe na execução ${execucao}`);
    if (parte.estado !== "aguardando-revisao") {
      throw new ExecutionError(`só se aprova parte em aguardando-revisao: a parte ${idDaParte} está ${parte.estado}`);
    }
    if (!parte.worktree || !parte.sha) {
      throw new ExecutionError(`a parte ${idDaParte} não tem worktree e commit registrados: não há o que juntar; ${comoRefazer(execucao, idDaParte)}`);
    }
    const branchDaIntegracao = registro.integracao?.branch;
    if (!branchDaIntegracao) throw new ExecutionError(`a execução ${execucao} não tem branch de integração registrada`);

    const escritor = createRecordWriter({ pasta: pastaDaExecucao, registro, agora, gravar });
    // revisar: true faz a branch fora do sha registrado deixar a parte aguardando-revisao, em vez de falhar.
    const desfecho = await juntar({
      parte: { id: parte.id, revisar: true }, worktree: parte.worktree, execucao, raizDoRepo, pastaTemporaria, branchDaIntegracao,
      filaDoGit: createSerialQueue(),
    }, parte.sha, execucao);
    if (desfecho.estado !== "pronta") return { aprovada: false, motivo: desfecho.motivo };

    const instante = agora();
    const resumo = [parte.resumo, RESUMO_DA_APROVACAO, desfecho.nota].filter(Boolean).join("\n");
    const proximo = updatePartState(escritor.registro(), { parte: parte.id, estado: "pronta", instante, resumo });
    try {
      await escritor.acrescentar({
        partes: proximo.partes.map((item) => (item.id === parte.id ? { ...item, aprovacao: { instante: instante.toISOString() } } : item)),
      });
    } catch (erro) {
      // A junção não se desfaz: aprovar de novo não acharia mais a branch. O retomar reconcilia o registro com a integração.
      throw new Error(`a parte já está na integração, mas o registro não foi gravado; rode node executor/resume.mjs ${execucao}`, { cause: erro });
    }
    return { aprovada: true, nota: desfecho.nota ?? null };
  }, avisar);
}

const comoRefazer = (execucao, parte) => `para refazê-la a partir da integração atual: node executor/resume.mjs ${execucao} --refazer ${parte}`;

/** @returns {Promise<{ estado: "pronta", nota?: string } | { estado: "aguardando-revisao", motivo: string }>} */
async function juntar(dados, sha, execucao) {
  const { branch } = dados.worktree;
  const parteId = dados.parte.id;
  try {
    const desfecho = await mergeAndComplete(dados, RESUMO_DA_APROVACAO, "", sha);
    if (desfecho.estado === "pronta") return { estado: "pronta", nota: desfecho.nota };
    return {
      estado: "aguardando-revisao",
      motivo: `não juntada: ${desfecho.motivo}\nA parte continua aguardando-revisao. O commit registrado é ${sha}: volte a branch ${branch} a ele no worktree e aprove de novo, ou ${comoRefazer(execucao, parteId)}`,
    };
  } catch (erro) {
    if (!(erro instanceof MergeConflictError)) throw erro;
    return {
      estado: "aguardando-revisao",
      motivo: `não juntada: ${erro.message}\nA parte continua aguardando-revisao. Não mexa na branch (mudar o commit faz a aprovação recusar): ${comoRefazer(execucao, parteId)}`,
    };
  }
}
