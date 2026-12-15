// Arquivos de segredo (.env, chaves, certificados): o CLAUDE.md proíbe que cheguem a um agente. Função pura.

const MODELOS_VERSIONADOS = /^\.env\.(example|sample|template)$/;
const NOMES = /^(\.env(\..+)?|\.envrc|\.npmrc|\.pypirc|\.netrc|id_(rsa|dsa|ecdsa|ed25519))$/;
const EXTENSOES = /\.(pem|key|pfx|p12|p8|jks|keystore)$/;

/** @param {string} caminhoNormal caminho com "/" */
export function pareceArquivoDeSegredo(caminhoNormal) {
  const nome = caminhoNormal.replace(/\/$/, "").split("/").pop().toLowerCase();
  if (MODELOS_VERSIONADOS.test(nome)) return false;
  return NOMES.test(nome) || EXTENSOES.test(nome);
}
