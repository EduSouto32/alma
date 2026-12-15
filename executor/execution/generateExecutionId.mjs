// Gera o id de uma execução no formato AAAAMMDD-HHMMSS-xxxx (UTC), recebendo data e fonte de aleatório por parâmetro.

import { randomInt } from "node:crypto";
import { ExecutionError } from "./executionError.mjs";

const ALFABETO = "0123456789abcdefghijklmnopqrstuvwxyz";
const TAMANHO_DO_SUFIXO = 4;

/** @param {number} valor  @param {number} digitos */
function preencher(valor, digitos) {
  return String(valor).padStart(digitos, "0");
}

/**
 * Monta o id no formato `AAAAMMDD-HHMMSS-xxxx` (em UTC, casando com `^[a-z0-9]+(-[a-z0-9]+)*$`).
 * @param {Date} data instante da execução (sem relógio global)
 * @param {(limite: number) => number} [aleatorio] devolve inteiro em `[0, limite)` (padrão: `crypto.randomInt`)
 * @returns {string}
 */
export function generateExecutionId(data, aleatorio = randomInt) {
  if (!(data instanceof Date) || Number.isNaN(data.getTime())) {
    throw new ExecutionError(`data inválida para gerar id da execução: ${JSON.stringify(data)}`);
  }
  const ano = data.getUTCFullYear();
  if (ano < 0 || ano > 9999) {
    throw new ExecutionError(`ano fora do intervalo 0000..9999 para gerar id da execução: ${ano}`);
  }
  if (typeof aleatorio !== "function") {
    throw new ExecutionError("aleatorio inválido: informe uma função que devolve inteiro em [0, limite)");
  }

  const dia = `${preencher(ano, 4)}${preencher(data.getUTCMonth() + 1, 2)}${preencher(data.getUTCDate(), 2)}`;
  const hora = `${preencher(data.getUTCHours(), 2)}${preencher(data.getUTCMinutes(), 2)}${preencher(data.getUTCSeconds(), 2)}`;

  let sufixo = "";
  for (let i = 0; i < TAMANHO_DO_SUFIXO; i++) {
    const indice = aleatorio(ALFABETO.length);
    if (!Number.isInteger(indice) || indice < 0 || indice >= ALFABETO.length) {
      throw new ExecutionError(`fonte de aleatório devolveu índice fora de 0..${ALFABETO.length - 1}: ${JSON.stringify(indice)}`);
    }
    sufixo += ALFABETO[indice];
  }

  return `${dia}-${hora}-${sufixo}`;
}
