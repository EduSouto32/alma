// A resposta do revisor segue o contrato? Função pura. `naoConferido` só é registrado: não impede PASSOU.

const VEREDITOS = ["PASSOU", "FALHOU", "NAO_PROVADO"];

/**
 * PASSOU com achado que bloqueia, ou FALHOU sem nenhum, é incoerente.
 * @param {unknown} resposta
 * @returns {string | null} o problema, ou null se a resposta é válida
 */
export function validarRespostaDoRevisor(resposta) {
  if (typeof resposta !== "object" || resposta === null) return "a resposta não é um objeto";
  if (!VEREDITOS.includes(resposta.veredito)) return `veredito desconhecido: ${JSON.stringify(resposta.veredito)}`;
  if (!Array.isArray(resposta.achados)) return "achados não é uma lista";
  for (const [indice, achado] of resposta.achados.entries()) {
    if (typeof achado !== "object" || achado === null || typeof achado.arquivo !== "string" || typeof achado.defeito !== "string") {
      return `o achado ${indice + 1} não tem arquivo e defeito em texto`;
    }
    if (typeof achado.bloqueia !== "boolean") return `o achado ${indice + 1} não diz se bloqueia (true ou false)`;
  }
  const bloqueiam = resposta.achados.some((achado) => achado.bloqueia);
  if (resposta.veredito === "PASSOU" && bloqueiam) return "PASSOU com achado que bloqueia";
  if (resposta.veredito === "FALHOU" && !bloqueiam) return "FALHOU sem nenhum achado que bloqueie";
  return null;
}
