// Monta a lista de argumentos do OpenCode (sem shell). Sempre em --pure, --format json e modelo privado fixo. Função pura.
import { validarTamanhoDaLinha } from "../comum/validarTamanhoDaLinha.mjs";
import { MODELO_PRIVADO } from "./configuracaoPrivada.mjs";

/** @param {{ prompt: string }} entrada @returns {string[]} */
export function montarArgumentos({ prompt }) {
  const argumentos = [
    "run",
    "--pure",
    "--format", "json",
    "-m", MODELO_PRIVADO,
    prompt,
  ];
  validarTamanhoDaLinha("opencode", argumentos);
  return argumentos;
}
