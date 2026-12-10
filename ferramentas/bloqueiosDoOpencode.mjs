// O que a NVIDIA não pode ler: as regras de leitura das configurações do OpenCode (a global da alma e a do projeto).
// O container de testes só recebe o que passa por elas. Funções puras.

/** Tira os comentários (`//` e `/* *\/`) e as vírgulas sobrando de um JSONC, sem mexer no que está dentro de texto. */
export function semComentarios(jsonc) {
  let saida = "";
  let emTexto = false;
  for (let i = 0; i < jsonc.length; i++) {
    const c = jsonc[i];
    if (emTexto) {
      saida += c;
      if (c === "\\") saida += jsonc[++i] ?? "";
      else if (c === '"') emTexto = false;
    } else if (c === '"') {
      emTexto = true;
      saida += c;
    } else if (c === "/" && jsonc[i + 1] === "/") {
      while (i < jsonc.length && jsonc[i] !== "\n") i++;
      saida += "\n";
    } else if (c === "/" && jsonc[i + 1] === "*") {
      const fim = jsonc.indexOf("*/", i + 2);
      i = fim === -1 ? jsonc.length : fim + 1;
    } else {
      saida += c;
    }
  }
  return saida.replace(/,(\s*[}\]])/g, "$1");
}

/**
 * As regras de leitura de uma configuração, na ordem em que aparecem. Lixo ou ausência é erro: sem saber o que é
 * bloqueado, nada pode ir para o container.
 * @returns {{ padrao: string, acao: string }[]}
 */
export function regrasDeLeitura(jsonc) {
  const leitura = JSON.parse(semComentarios(jsonc.replace(/^﻿/, "")))?.permission?.read;
  if (leitura === undefined) return [];
  if (typeof leitura === "string") return [{ padrao: "*", acao: leitura }];
  return Object.entries(leitura).map(([padrao, acao]) => ({ padrao, acao }));
}

const ESPECIAIS = /[.+^${}()|[\]\\]/g;

/** O curinga do OpenCode: `*` (e `**`) casa qualquer trecho, inclusive com barras; `?` casa um caractere. */
export function casaCuringa(padrao, caminho) {
  const corpo = padrao.replace(ESPECIAIS, "\\$&").replace(/\*+/g, ".*").replace(/\?/g, ".");
  return new RegExp(`^${corpo}$`, "i").test(caminho);
}

/**
 * O arquivo é bloqueado? Vale a última regra que casa, como no OpenCode. Uma regra casa com o caminho relativo ou com
 * ele com barra na frente: assim `**\/appsettings*.json` pega também o da raiz.
 */
export function bloqueado(caminhoRelativo, regras) {
  const relativo = caminhoRelativo.replaceAll("\\", "/");
  let acao = "allow";
  for (const regra of regras) {
    if (casaCuringa(regra.padrao, relativo) || casaCuringa(regra.padrao, `/${relativo}`)) acao = regra.acao;
  }
  return acao === "deny";
}
