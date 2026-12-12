// Monta o ambiente isolado do OpenCode: pasta temporária vazia em XDG_CONFIG_HOME,
// permissões do modo privado em OPENCODE_CONFIG_CONTENT e remoção de toda OPENCODE_* herdada. Função pura.
import { CONFIGURACAO_PRIVADA } from "./configuracaoPrivada.mjs";

const CONFIGURACAO_SERIALIZADA = JSON.stringify(CONFIGURACAO_PRIVADA);

/**
 * @param {{ pastaDeConfig: string, ambienteBase?: NodeJS.ProcessEnv }} entrada
 * @returns {Record<string, string>}
 */
export function montarAmbiente({ pastaDeConfig, ambienteBase = process.env }) {
  const ambiente = {};
  for (const [chave, valor] of Object.entries(ambienteBase)) {
    if (valor === undefined) continue;
    if (/^opencode_/i.test(chave)) continue;
    if (/^xdg_config_home$/i.test(chave)) continue;
    ambiente[chave] = valor;
  }
  ambiente.XDG_CONFIG_HOME = pastaDeConfig;
  ambiente.OPENCODE_CONFIG_CONTENT = CONFIGURACAO_SERIALIZADA;
  return ambiente;
}
