// Quais IAs que a parte usa estão no limite da cota, segundo a decisão do cota.mjs. Função pura.
import { PAPEIS } from "../plano/papeis.mjs";

/** O executor `gemini` gasta a cota do Gemini; os outros (implementador, testador, explorador, revisor) gastam a do Claude. */
const IA_DO_EXECUTOR = Object.freeze({ gemini: "Gemini" });
const IAS_NO_LIMITE = Object.freeze({
  "gemini-no-limite": ["Gemini"],
  "claude-no-limite": ["Claude"],
  "os-dois-no-limite": ["Gemini", "Claude"],
});

/**
 * Parte com `revisar: true` também usa o Claude (o revisor), mesmo que quem implementa seja o Gemini.
 * @param {string} decisao "normal", "gemini-no-limite", "claude-no-limite" ou "os-dois-no-limite"
 * @param {{ papel: string, revisar?: boolean }} parte
 * @returns {("Gemini" | "Claude")[]} vazio se a parte pode rodar
 */
export function iasDaParteNoLimite(decisao, parte) {
  const usadas = new Set([IA_DO_EXECUTOR[PAPEIS[parte.papel].executor] ?? "Claude"]);
  if (parte.revisar === true) usadas.add("Claude");
  return (IAS_NO_LIMITE[decisao] ?? []).filter((ia) => usadas.has(ia));
}
