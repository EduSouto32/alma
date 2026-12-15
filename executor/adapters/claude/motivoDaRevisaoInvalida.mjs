// Confere a resposta do revisor contra o esquema e a regra do veredito. Função pura.
// FALHOU exige ao menos um achado que bloqueia; PASSOU não pode ter nenhum. O resto (observações) não bloqueia.
import { VEREDITOS } from "./esquemaDaRevisao.mjs";

const texto = (valor) => typeof valor === "string";

function motivoDoAchado(achado, i) {
  if (achado === null || typeof achado !== "object" || Array.isArray(achado)) return `achado ${i}: não é um objeto`;
  if (!texto(achado.arquivo) || !texto(achado.defeito) || !texto(achado.correcao)) return `achado ${i}: arquivo, defeito e correcao precisam ser texto`;
  if (achado.linha !== null && !(Number.isInteger(achado.linha) && achado.linha >= 1)) return `achado ${i}: linha precisa ser inteiro de 1 em diante, ou null`;
  if (typeof achado.bloqueia !== "boolean") return `achado ${i}: bloqueia precisa ser verdadeiro ou falso`;
  return null;
}

/** @returns {string | null} o motivo de a resposta ser inválida, ou null */
export function motivoDaRevisaoInvalida(resposta) {
  if (resposta === null || typeof resposta !== "object" || Array.isArray(resposta)) return "a resposta não é um objeto";
  if (!VEREDITOS.includes(resposta.veredito)) return `veredito inválido: ${JSON.stringify(resposta.veredito)}`;
  if (!Array.isArray(resposta.achados)) return "achados precisa ser uma lista";
  if (!texto(resposta.naoConferido)) return "naoConferido precisa ser texto";
  for (const [i, achado] of resposta.achados.entries()) {
    const motivo = motivoDoAchado(achado, i);
    if (motivo) return motivo;
  }
  const bloqueiam = resposta.achados.some((achado) => achado.bloqueia);
  if (resposta.veredito === "FALHOU" && !bloqueiam) return "o veredito é FALHOU, mas nenhum achado bloqueia";
  if (resposta.veredito === "PASSOU" && bloqueiam) return "o veredito é PASSOU, mas há achado que bloqueia";
  return null;
}
