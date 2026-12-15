// Builds OpenCode's isolated environment: PWD in the part's folder (it opens PWD, not the process cwd; inherited, it would read another folder), an empty temporary folder in XDG_CONFIG_HOME,
// the profile's permissions in OPENCODE_CONFIG_CONTENT, and removal of every inherited OPENCODE_* variable. Pure function.
import { PRIVATE_PROFILE } from "./opencodeProfiles.mjs";

// The skills and instructions in ~/.claude belong to the owner, and a configuration inside the project could change agents and permissions.
const WITHOUT_OUTSIDE_INSTRUCTIONS = Object.freeze({
  OPENCODE_DISABLE_CLAUDE_CODE: "1",
  OPENCODE_DISABLE_EXTERNAL_SKILLS: "1",
  OPENCODE_DISABLE_PROJECT_CONFIG: "1",
});

/**
 * @param {{ pasta: string, pastaDeConfig: string, ambienteBase?: NodeJS.ProcessEnv, perfil?: import("./opencodeProfiles.mjs").PerfilDoOpencode }} input
 * @returns {Record<string, string>}
 */
export function buildEnvironment({ pasta, pastaDeConfig, ambienteBase = process.env, perfil = PRIVATE_PROFILE }) {
  const environment = {};
  for (const [key, value] of Object.entries(ambienteBase)) {
    if (value === undefined) continue;
    if (/^opencode_/i.test(key)) continue;
    if (/^(xdg_config_home|pwd|oldpwd)$/i.test(key)) continue;
    environment[key] = value;
  }
  environment.PWD = pasta;
  environment.XDG_CONFIG_HOME = pastaDeConfig;
  Object.assign(environment, WITHOUT_OUTSIDE_INSTRUCTIONS);
  environment.OPENCODE_CONFIG_CONTENT = JSON.stringify(perfil.configuracao);
  return environment;
}
