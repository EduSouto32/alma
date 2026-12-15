// The text of one review round for the part's summary: verdict, findings (file:line and defect) and what was not checked.
// A finding that does not block is an observation. Pure function.

/**
 * @param {string} title e.g.: "review", "re-review"
 * @param {{ veredito: string, achados: { arquivo: string, linha: number | null, defeito: string, bloqueia: boolean }[], naoConferido: string }} revisao
 */
export function describeReview(title, { veredito, achados, naoConferido }) {
  const lines = [`${title}: ${veredito}`];
  for (const { arquivo, linha, defeito, bloqueia } of achados) {
    const place = linha === null || linha === undefined ? arquivo : `${arquivo}:${linha}`;
    lines.push(`- ${bloqueia ? "" : "observation: "}${place} ${defeito}`);
  }
  if (typeof naoConferido === "string" && naoConferido.trim() !== "") lines.push(`not checked: ${naoConferido.trim()}`);
  return lines.join("\n");
}
