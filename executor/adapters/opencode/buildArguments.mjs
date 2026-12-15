// Builds the OpenCode argument list (no shell). Always with --pure and --format json, with the profile's model. Pure function.
import { validateLineSize } from "../shared/validateLineSize.mjs";
import { PRIVATE_PROFILE } from "./opencodeProfiles.mjs";

/** @param {{ prompt: string, perfil?: import("./opencodeProfiles.mjs").PerfilDoOpencode }} input @returns {string[]} */
export function buildArguments({ prompt, perfil = PRIVATE_PROFILE }) {
  const args = [
    "run",
    "--pure",
    "--format", "json",
    "--print-logs", "--log-level", "ERROR", // no stderr: this is where the missing quota shows up (see runOnOpencode.mjs)
    "-m", perfil.modelo,
    prompt,
  ];
  validateLineSize("opencode", args);
  return args;
}
