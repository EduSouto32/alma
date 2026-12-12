// Estados de uma parte da execução e as transições permitidas entre eles. Função pura.

import { ErroDeExecucao } from "./erroDeExecucao.mjs";

/**
 * @typedef {"pendente" | "rodando" | "pronta" | "falhou" | "aguardando-revisao" | "bloqueada"} EstadoDaParte
 */

/** @type {Readonly<Record<EstadoDaParte, readonly EstadoDaParte[]>>} */
export const TRANSICOES_DE_ESTADO = Object.freeze({
  pendente: Object.freeze(["rodando", "bloqueada"]),
  rodando: Object.freeze(["pronta", "falhou", "aguardando-revisao", "bloqueada"]),
  pronta: Object.freeze([]),
  // falhou → pendente: o dono manda retomar. falhou → pronta: a junção aconteceu, mas o registro não chegou a gravá-la.
  falhou: Object.freeze(["rodando", "pendente", "pronta"]),
  // aguardando-revisao → pendente: o dono manda refazer a parte do zero numa tentativa nova.
  "aguardando-revisao": Object.freeze(["pronta", "rodando", "falhou", "pendente"]),
  bloqueada: Object.freeze(["pendente", "rodando"]),
});

/** @type {readonly EstadoDaParte[]} */
export const ESTADOS_DA_PARTE = Object.freeze(Object.keys(TRANSICOES_DE_ESTADO));

/**
 * Informa se o valor é um estado conhecido de parte da execução.
 * @param {unknown} estado
 * @returns {estado is EstadoDaParte}
 */
export function estadoExiste(estado) {
  return typeof estado === "string" && Object.hasOwn(TRANSICOES_DE_ESTADO, estado);
}

/**
 * Aplica a transição de estado de uma parte; lança ErroDeExecucao com os dois estados quando inválida.
 * @param {EstadoDaParte} atual
 * @param {EstadoDaParte} proximo
 * @returns {EstadoDaParte}
 */
export function transicionarEstado(atual, proximo) {
  const permitidos = estadoExiste(atual) ? TRANSICOES_DE_ESTADO[atual] : null;
  if (!permitidos || !permitidos.includes(proximo)) {
    throw new ErroDeExecucao(`transição de estado inválida: ${JSON.stringify(atual)} → ${JSON.stringify(proximo)}`);
  }
  return proximo;
}
