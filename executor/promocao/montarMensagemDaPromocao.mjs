// A mensagem padrão do commit da promoção: o objetivo do plano e a lista das partes. Função pura.

/** @param {{ id: string, objetivo: string, partes: { id: string, papel: string }[] }} registro */
export function montarMensagemDaPromocao({ id, objetivo, partes }) {
  const linhas = partes.map((parte) => `- ${parte.id} (${parte.papel})`);
  return `${objetivo.trim()}\n\nPartes da execução ${id}:\n${linhas.join("\n")}\n`;
}
