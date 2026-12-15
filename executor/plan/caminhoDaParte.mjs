// Os caminhos que uma parte declara (arquivos dela e pontos de partida): forma e sobreposição. Funções puras.

import { pareceArquivoDeSegredo } from "./arquivoDeSegredo.mjs";

/** Caminho relativo à raiz do repositório, com "/", sem espaços nas pontas e sem segmentos "." ou vazios. */
export function normalizarCaminho(caminho) {
  const segmentos = caminho.trim().replaceAll("\\", "/").split("/");
  const absoluto = segmentos[0] === "";
  const limpos = segmentos.filter((segmento) => segmento !== "" && segmento !== ".");
  return (absoluto ? "/" : "") + limpos.join("/");
}

/**
 * Motivo de o caminho não servir num plano, ou null se serve.
 * @param {unknown} caminho
 * @returns {string | null}
 */
export function motivoDeCaminhoInvalido(caminho) {
  if (typeof caminho !== "string" || caminho.trim() === "") return "caminho vazio";
  const normal = normalizarCaminho(caminho);
  if (/^([a-zA-Z]:|\/|~)/.test(normal)) return "use um caminho relativo à raiz do repositório";
  if (normal === "") return "a raiz inteira não é um caminho de parte";
  if (normal.split("/").includes("..")) return "caminho com '..' sai do repositório";
  if (pareceArquivoDeSegredo(normal)) return "arquivo de segredo não entra num plano";
  return null;
}

/**
 * Os dois caminhos tocam o mesmo arquivo? Um caminho cobre tudo abaixo dele, com ou sem "/" no fim.
 * Compara sem caixa: no Windows e no Mac, "A.ts" e "a.ts" são o mesmo arquivo.
 */
export function caminhosSeSobrepoem(a, b) {
  const x = normalizarCaminho(a).toLowerCase();
  const y = normalizarCaminho(b).toLowerCase();
  return x === y || x.startsWith(`${y}/`) || y.startsWith(`${x}/`);
}

/**
 * O item de `arquivos` cobre o caminho? O item cobre ele mesmo e tudo abaixo dele, com ou sem "/" no fim.
 * Mesma comparação sem caixa de caminhosSeSobrepoem. A raiz (".", "") não cobre nada.
 */
export function caminhoCobre(item, caminho) {
  const base = normalizarCaminho(item).toLowerCase();
  if (base === "") return false;
  const alvo = normalizarCaminho(caminho).toLowerCase();
  return alvo === base || alvo.startsWith(`${base}/`);
}
