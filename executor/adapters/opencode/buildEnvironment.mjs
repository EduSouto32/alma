// Monta o ambiente isolado do OpenCode: PWD na pasta da parte (ele abre o PWD, não o cwd do processo; herdado, leria outra pasta), pasta temporária vazia em XDG_CONFIG_HOME,
// permissões do perfil em OPENCODE_CONFIG_CONTENT e remoção de toda OPENCODE_* herdada. Função pura.
import { PRIVATE_PROFILE } from "./opencodeProfiles.mjs";

// As skills e as instruções do ~/.claude são do dono, e uma configuração dentro do projeto poderia mudar agentes e permissões.
const SEM_INSTRUCOES_DE_FORA = Object.freeze({
  OPENCODE_DISABLE_CLAUDE_CODE: "1",
  OPENCODE_DISABLE_EXTERNAL_SKILLS: "1",
  OPENCODE_DISABLE_PROJECT_CONFIG: "1",
});

/**
 * @param {{ pasta: string, pastaDeConfig: string, ambienteBase?: NodeJS.ProcessEnv, perfil?: import("./opencodeProfiles.mjs").PerfilDoOpencode }} entrada
 * @returns {Record<string, string>}
 */
export function buildEnvironment({ pasta, pastaDeConfig, ambienteBase = process.env, perfil = PRIVATE_PROFILE }) {
  const ambiente = {};
  for (const [chave, valor] of Object.entries(ambienteBase)) {
    if (valor === undefined) continue;
    if (/^opencode_/i.test(chave)) continue;
    if (/^(xdg_config_home|pwd|oldpwd)$/i.test(chave)) continue;
    ambiente[chave] = valor;
  }
  ambiente.PWD = pasta;
  ambiente.XDG_CONFIG_HOME = pastaDeConfig;
  Object.assign(ambiente, SEM_INSTRUCOES_DE_FORA);
  ambiente.OPENCODE_CONFIG_CONTENT = JSON.stringify(perfil.configuracao);
  return ambiente;
}
