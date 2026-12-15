// Monta a lista de argumentos do agy (sem shell). Sempre --sandbox; nunca --mode auto. Função pura.
// O terminal fica liberado (--dangerously-skip-permissions) porque sem ele o agy não lista nem busca, e lista de permissões não funciona sem
// interação; o --sandbox é o que o prende à pasta (decisão do dono, 2026-12-12).
// O agy só aceita o prompt como argumento (-p; por stdin só no modo stream-json). O Windows limita a linha de comando
// a 32767 caracteres, medida depois de escapar aspas e barras, então o teto vale para a linha montada, não para o prompt.
import { validarTamanhoDaLinha } from "../shared/validarTamanhoDaLinha.mjs";
import { MODELO_DO_AGY } from "./modelosDoAgy.mjs";
import { MODO_DO_AGY } from "./modosDoAgy.mjs";

/** @param {{ prompt: string, modo: "leitura" | "implementacao", arquivoDoEsquema: string }} entrada @returns {string[]} */
export function montarArgumentos({ prompt, modo, arquivoDoEsquema }) {
  if (!Object.hasOwn(MODO_DO_AGY, modo)) throw new Error(`modo desconhecido: ${modo}`);
  const argumentos = [
    "-p", prompt,
    "--model", MODELO_DO_AGY[modo],
    "--mode", MODO_DO_AGY[modo],
    "--sandbox",
    "--dangerously-skip-permissions",
    "--output-format", "json",
    "--json-schema", arquivoDoEsquema,
  ];
  validarTamanhoDaLinha("agy", argumentos);
  return argumentos;
}
