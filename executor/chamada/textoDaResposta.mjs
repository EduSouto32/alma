// O que o orquestrador lê: a resposta da IA e as quatro linhas que a skill delegar pede a todo agente. Função pura.

/**
 * @param {{ ia: string, modo: string, status: string, resumo: string, pendente: string, registro: string, arquivos: string }} resposta
 * @returns {string}
 */
export function textoDaResposta({ ia, modo, status, resumo, pendente, registro, arquivos }) {
  return [
    ...(resumo ? [resumo, ""] : []),
    `STATUS: ${status}`,
    `ARQUIVOS: ${arquivos || "nada"}`,
    `VERIFICAÇÃO: ${ia} (${modo}) | ${registro}`,
    `PENDENTE: ${pendente || "nada"}`,
  ].join("\n");
}
