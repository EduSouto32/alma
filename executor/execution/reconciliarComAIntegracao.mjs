// Primeiro passo da retomada: acerta o registro com o que o git prova. Parte não pronta cuja junção já está na integração
// vira "pronta" (o processo morreu depois de juntar e antes de gravar); "rodando" sem junção vira "falhou" (o processo morreu).
// O sha de uma parte que falhou não prova check verde: a junção é a única prova.
import { ErroDeExecucao } from "./erroDeExecucao.mjs";
import { transicionarEstado } from "./estadoDaParte.mjs";

export const RESUMO_DA_JUNCAO_ENCONTRADA = "junção encontrada na integração; o registro não chegou a gravá-la";
export const RESUMO_DO_PROCESSO_MORTO = "o processo morreu antes de gravar o desfecho da parte";

/**
 * O que a reconciliação fará, sem gravar nada: para cada parte, o estado que ela terá depois.
 * @param {import("./registroDaExecucao.mjs").RegistroDaExecucao["partes"]} partes
 * @param {Set<string>} juntadas ids com commit de junção na integração
 * @returns {Map<string, "pronta" | "falhou">} só as partes que mudam
 * @throws {ErroDeExecucao} parte juntada num estado de onde não se chega a pronta (registro inconsistente)
 */
export function planejarReconciliacao(partes, juntadas) {
  const mudancas = new Map();
  for (const parte of partes) {
    if (parte.estado === "pronta") continue;
    if (juntadas.has(parte.id)) {
      try {
        transicionarEstado(parte.estado, "pronta");
      } catch (erro) {
        throw new ErroDeExecucao(`o registro está inconsistente: a parte ${JSON.stringify(parte.id)} está ${parte.estado}, mas a integração já tem a junção dela`, { cause: erro });
      }
      mudancas.set(parte.id, "pronta");
    } else if (parte.estado === "rodando") {
      mudancas.set(parte.id, "falhou");
    }
  }
  return mudancas;
}

/** @param {ReturnType<typeof import("./escritorDoRegistro.mjs").criarEscritorDoRegistro>} escritor  @param {Map<string, "pronta" | "falhou">} mudancas */
export async function aplicarReconciliacao(escritor, mudancas) {
  for (const [id, estado] of mudancas) {
    await escritor.mudarParte(id, estado, { resumo: estado === "pronta" ? RESUMO_DA_JUNCAO_ENCONTRADA : RESUMO_DO_PROCESSO_MORTO });
  }
}
