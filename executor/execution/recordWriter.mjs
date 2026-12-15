// O único escritor do registro da execução: guarda o registro em memória e grava cada mudança numa fila,
// então duas partes terminando juntas nunca se atropelam. A gravação que falha é tentada de novo; só depois
// de todas as tentativas o erro sobe, e a memória continua no último registro gravado.
import { setTimeout as esperarPadrao } from "node:timers/promises";
import { createSerialQueue } from "./serialQueue.mjs";
import { writeRecord } from "./writeRecord.mjs";
import { noteWaitingPart, updatePartState } from "./executionRecord.mjs";

export const WRITE_ATTEMPTS = 3;
const ESPERA_ENTRE_TENTATIVAS_EM_MS = 50;

/**
 * @param {{ pasta: string, registro: import("./executionRecord.mjs").RegistroDaExecucao, agora: () => Date,
 *           gravar?: typeof writeRecord, tentativas?: number, esperar?: (ms: number) => Promise<void> }} dados
 */
export function createRecordWriter({
  pasta, registro, agora, gravar = writeRecord, tentativas = WRITE_ATTEMPTS, esperar = esperarPadrao,
}) {
  let atual = registro;
  const fila = createSerialQueue();
  async function gravarComTentativas(proximo) {
    for (let tentativa = 1; ; tentativa++) {
      try {
        return await gravar(pasta, proximo);
      } catch (erro) {
        if (tentativa >= tentativas) throw erro;
        await esperar(ESPERA_ENTRE_TENTATIVAS_EM_MS * tentativa);
      }
    }
  }
  const persistir = (mudar) =>
    fila(async () => {
      const proximo = mudar(atual);
      await gravarComTentativas(proximo);
      atual = proximo; // só vale depois de gravado
      return atual;
    });
  return {
    registro: () => atual,
    gravarAgora: () => persistir((r) => r),
    /** @param {string} parte  @param {import("./partState.mjs").EstadoDaParte} estado  @param {{ resumo?: string | null, log?: string | null, worktree?: object | null, sha?: string | null, executor?: string | null, motivoDaTroca?: string | null }} [detalhes] */
    mudarParte: (parte, estado, { resumo, log, worktree, sha, executor, motivoDaTroca } = {}) =>
      persistir((r) => updatePartState(r, { parte, estado, instante: agora(), resumo, log, worktree, sha, executor, motivoDaTroca })),
    /** Grava por que a parte continua pendente (cota, dependência adiada), sem transição de estado. */
    anotarEspera: (parte, motivo) => persistir((r) => noteWaitingPart(r, { parte, motivo, instante: agora() })),
    /** Campos do registro fora das partes (integração, situação, check final). */
    acrescentar: (campos) => persistir((r) => ({ ...r, ...campos })),
  };
}
