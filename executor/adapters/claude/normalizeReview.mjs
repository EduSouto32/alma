// Leaves the reviewer's already validated response ready to go into prompts and logs: line breaks become spaces
// and each text fits its limit (the excess is cut, with an ellipsis). Pure function.
import { TEXT_LIMITS } from "./reviewSchema.mjs";

function fitText(text, limit) {
  const inOneLine = text.replace(/\s*[\r\n]+\s*/g, " ").trim();
  return inOneLine.length <= limit ? inOneLine : `${inOneLine.slice(0, limit - 1)}…`;
}

/** @param {{ veredito: string, achados: object[], naoConferido: string }} review */
export function normalizeReview({ veredito, achados, naoConferido }) {
  return {
    veredito,
    achados: achados.map((a) => ({
      arquivo: fitText(a.arquivo, TEXT_LIMITS.arquivo),
      linha: a.linha,
      defeito: fitText(a.defeito, TEXT_LIMITS.defeito),
      correcao: fitText(a.correcao, TEXT_LIMITS.correcao),
      bloqueia: a.bloqueia,
    })),
    naoConferido: fitText(naoConferido, TEXT_LIMITS.naoConferido),
  };
}
