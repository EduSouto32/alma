// Monta a lista de argumentos do OpenCode (sem shell). Sempre em --pure e --format json, com o modelo do perfil. Função pura.
import { validarTamanhoDaLinha } from "../shared/validarTamanhoDaLinha.mjs";
import { PERFIL_PRIVADO } from "./perfisDoOpencode.mjs";

/** @param {{ prompt: string, perfil?: import("./perfisDoOpencode.mjs").PerfilDoOpencode }} entrada @returns {string[]} */
export function montarArgumentos({ prompt, perfil = PERFIL_PRIVADO }) {
  const argumentos = [
    "run",
    "--pure",
    "--format", "json",
    "--print-logs", "--log-level", "ERROR", // no stderr: é onde a falta de cota aparece (ver rodarNoOpencode.mjs)
    "-m", perfil.modelo,
    prompt,
  ];
  validarTamanhoDaLinha("opencode", argumentos);
  return argumentos;
}
