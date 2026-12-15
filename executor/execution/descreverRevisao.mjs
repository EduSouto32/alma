// O texto de uma rodada de revisão para o resumo da parte: veredito, achados (arquivo:linha e defeito) e o que não foi conferido.
// Achado que não bloqueia é observação. Função pura.

/**
 * @param {string} titulo ex.: "revisão", "re-revisão"
 * @param {{ veredito: string, achados: { arquivo: string, linha: number | null, defeito: string, bloqueia: boolean }[], naoConferido: string }} revisao
 */
export function descreverRevisao(titulo, { veredito, achados, naoConferido }) {
  const linhas = [`${titulo}: ${veredito}`];
  for (const { arquivo, linha, defeito, bloqueia } of achados) {
    const lugar = linha === null || linha === undefined ? arquivo : `${arquivo}:${linha}`;
    linhas.push(`- ${bloqueia ? "" : "observação: "}${lugar} ${defeito}`);
  }
  if (typeof naoConferido === "string" && naoConferido.trim() !== "") linhas.push(`não conferido: ${naoConferido.trim()}`);
  return linhas.join("\n");
}
