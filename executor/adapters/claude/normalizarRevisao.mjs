// Deixa a resposta já validada do revisor pronta para entrar em prompt e registro: quebras de linha viram espaço
// e cada texto passa a caber no limite (o excedente é cortado, com reticências). Função pura.
import { LIMITES_DE_TEXTO } from "./esquemaDaRevisao.mjs";

function ajustar(texto, limite) {
  const emUmaLinha = texto.replace(/\s*[\r\n]+\s*/g, " ").trim();
  return emUmaLinha.length <= limite ? emUmaLinha : `${emUmaLinha.slice(0, limite - 1)}…`;
}

/** @param {{ veredito: string, achados: object[], naoConferido: string }} revisao */
export function normalizarRevisao({ veredito, achados, naoConferido }) {
  return {
    veredito,
    achados: achados.map((a) => ({
      arquivo: ajustar(a.arquivo, LIMITES_DE_TEXTO.arquivo),
      linha: a.linha,
      defeito: ajustar(a.defeito, LIMITES_DE_TEXTO.defeito),
      correcao: ajustar(a.correcao, LIMITES_DE_TEXTO.correcao),
      bloqueia: a.bloqueia,
    })),
    naoConferido: ajustar(naoConferido, LIMITES_DE_TEXTO.naoConferido),
  };
}
