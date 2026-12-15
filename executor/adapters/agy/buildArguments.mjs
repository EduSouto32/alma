// Monta a lista de argumentos do agy (sem shell). Sempre --sandbox; nunca --mode auto. Função pura.
// O terminal fica liberado (--dangerously-skip-permissions) porque sem ele o agy não lista nem busca, e lista de permissões não funciona sem
// interação; o --sandbox é o que o prende à pasta (decisão do dono, 2026-12-12).
// O agy só aceita o prompt como argumento (-p; por stdin só no modo stream-json). O Windows limita a linha de comando
// a 32767 caracteres, medida depois de escapar aspas e barras, então o teto vale para a linha montada, não para o prompt.
import { validateLineSize } from "../shared/validateLineSize.mjs";
import { AGY_MODEL } from "./agyModels.mjs";
import { AGY_MODE } from "./agyModes.mjs";

/** @param {{ prompt: string, modo: "leitura" | "implementacao", arquivoDoEsquema: string }} entrada @returns {string[]} */
export function buildArguments({ prompt, modo, arquivoDoEsquema }) {
  if (!Object.hasOwn(AGY_MODE, modo)) throw new Error(`modo desconhecido: ${modo}`);
  const argumentos = [
    "-p", prompt,
    "--model", AGY_MODEL[modo],
    "--mode", AGY_MODE[modo],
    "--sandbox",
    "--dangerously-skip-permissions",
    "--output-format", "json",
    "--json-schema", arquivoDoEsquema,
  ];
  validateLineSize("agy", argumentos);
  return argumentos;
}
