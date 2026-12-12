// A decisão da cota diz que o Gemini está no limite? A do Claude não importa aqui: o executor só chama o Gemini. Função pura.

/** @param {string} decisao */
export function geminiNoLimite(decisao) {
  return decisao === "gemini-no-limite" || decisao === "os-dois-no-limite";
}
