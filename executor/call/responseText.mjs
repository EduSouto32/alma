// What the orchestrator reads: the AI response and the four lines that the delegating skill asks of every agent. Pure function.

/**
 * @param {{ ia: string, modo: string, status: string, resumo: string, pendente: string, registro: string, arquivos: string }} response
 * @returns {string}
 */
export function responseText({ ia, modo, status, resumo, pendente, registro, arquivos }) {
  return [
    ...(resumo ? [resumo, ""] : []),
    `STATUS: ${status}`,
    `ARQUIVOS: ${arquivos || "nada"}`,
    `VERIFICAÇÃO: ${ia} (${modo}) | ${registro}`,
    `PENDENTE: ${pendente || "nada"}`,
  ].join("\n");
}
