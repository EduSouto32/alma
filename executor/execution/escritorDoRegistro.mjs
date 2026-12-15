// O único escritor do registro da execução: guarda o registro em memória e grava cada mudança numa fila,
// então duas partes terminando juntas nunca se atropelam. A gravação que falha é tentada de novo; só depois
// de todas as tentativas o erro sobe, e a memória continua no último registro gravado.
import { setTimeout as esperarPadrao } from "node:timers/promises";
import { criarFilaSerial } from "./filaSerial.mjs";
import { gravarRegistro } from "./gravarRegistro.mjs";
import { anotarEsperaDaParte, atualizarEstadoDaParte } from "./registroDaExecucao.mjs";

export const TENTATIVAS_DE_GRAVACAO = 3;
const ESPERA_ENTRE_TENTATIVAS_EM_MS = 50;

/**
 * @param {{ pasta: string, registro: import("./registroDaExecucao.mjs").RegistroDaExecucao, agora: () => Date,
 *           gravar?: typeof gravarRegistro, tentativas?: number, esperar?: (ms: number) => Promise<void> }} dados
 */
export function criarEscritorDoRegistro({
  pasta, registro, agora, gravar = gravarRegistro, tentativas = TENTATIVAS_DE_GRAVACAO, esperar = esperarPadrao,
}) {
  let atual = registro;
  const fila = criarFilaSerial();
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
    /** @param {string} parte  @param {import("./estadoDaParte.mjs").EstadoDaParte} estado  @param {{ resumo?: string | null, log?: string | null, worktree?: object | null, sha?: string | null, executor?: string | null, motivoDaTroca?: string | null }} [detalhes] */
    mudarParte: (parte, estado, { resumo, log, worktree, sha, executor, motivoDaTroca } = {}) =>
      persistir((r) => atualizarEstadoDaParte(r, { parte, estado, instante: agora(), resumo, log, worktree, sha, executor, motivoDaTroca })),
    /** Grava por que a parte continua pendente (cota, dependência adiada), sem transição de estado. */
    anotarEspera: (parte, motivo) => persistir((r) => anotarEsperaDaParte(r, { parte, motivo, instante: agora() })),
    /** Campos do registro fora das partes (integração, situação, check final). */
    acrescentar: (campos) => persistir((r) => ({ ...r, ...campos })),
  };
}
