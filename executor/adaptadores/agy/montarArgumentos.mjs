// Monta a lista de argumentos do agy (sem shell). Sempre --sandbox; nunca --mode auto. Função pura.
// O agy só aceita o prompt como argumento (-p; por stdin só no modo stream-json). O Windows limita a linha de comando
// a 32767 caracteres, medida depois de escapar aspas e barras, então o teto vale para a linha montada, não para o prompt.
import { ErroDePromptGrandeDemaisDoAgy } from "./errosDoAgy.mjs";
import { MODO_DO_AGY } from "./modosDoAgy.mjs";
import { tamanhoDaLinhaDeComando } from "./tamanhoDaLinhaDeComando.mjs";

export const TETO_DA_LINHA_DE_COMANDO = 24_000;

/** @param {{ prompt: string, modo: "leitura" | "implementacao", arquivoDoEsquema: string }} entrada @returns {string[]} */
export function montarArgumentos({ prompt, modo, arquivoDoEsquema }) {
  if (!Object.hasOwn(MODO_DO_AGY, modo)) throw new Error(`modo desconhecido: ${modo}`);
  const argumentos = [
    "-p", prompt,
    "--mode", MODO_DO_AGY[modo],
    "--sandbox",
    "--dangerously-skip-permissions",
    "--output-format", "json",
    "--json-schema", arquivoDoEsquema,
  ];
  const tamanho = tamanhoDaLinhaDeComando(argumentos);
  if (tamanho > TETO_DA_LINHA_DE_COMANDO) throw new ErroDePromptGrandeDemaisDoAgy(tamanho, TETO_DA_LINHA_DE_COMANDO);
  return argumentos;
}
