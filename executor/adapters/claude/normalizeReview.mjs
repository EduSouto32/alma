// Deixa a resposta já validada do reviewer pronta para entrar em prompt e registro: quebras de linha viram espaço
// e cada texto passa a caber no limite (o excedente é cortado, com reticências). Função pura.
import { TEXT_LIMITS } from "./reviewSchema.mjs";

function ajustar(texto, limite) {
  const emUmaLinha = texto.replace(/\s*[\r\n]+\s*/g, " ").trim();
  return emUmaLinha.length <= limite ? emUmaLinha : `${emUmaLinha.slice(0, limite - 1)}…`;
}

/** @param {{ veredito: string, achados: object[], naoConferido: string }} revisao */
export function normalizeReview({ veredito, achados, naoConferido }) {
  return {
    veredito,
    achados: achados.map((a) => ({
      arquivo: ajustar(a.arquivo, TEXT_LIMITS.arquivo),
      linha: a.linha,
      defeito: ajustar(a.defeito, TEXT_LIMITS.defeito),
      correcao: ajustar(a.correcao, TEXT_LIMITS.correcao),
      bloqueia: a.bloqueia,
    })),
    naoConferido: ajustar(naoConferido, TEXT_LIMITS.naoConferido),
  };
}
