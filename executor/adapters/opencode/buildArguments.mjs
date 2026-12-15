// Monta a lista de argumentos do OpenCode (sem shell). Sempre em --pure e --format json, com o modelo do perfil. Função pura.
import { validateLineSize } from "../shared/validateLineSize.mjs";
import { PRIVATE_PROFILE } from "./opencodeProfiles.mjs";

/** @param {{ prompt: string, perfil?: import("./opencodeProfiles.mjs").PerfilDoOpencode }} entrada @returns {string[]} */
export function buildArguments({ prompt, perfil = PRIVATE_PROFILE }) {
  const argumentos = [
    "run",
    "--pure",
    "--format", "json",
    "--print-logs", "--log-level", "ERROR", // no stderr: é onde a falta de cota aparece (ver runOnOpencode.mjs)
    "-m", perfil.modelo,
    prompt,
  ];
  validateLineSize("opencode", argumentos);
  return argumentos;
}
