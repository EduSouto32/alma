// Deriva um nome curto e legível para a sessão a partir do diretório de trabalho. Função pura.

const NOME_PADRAO = "sessão";

/**
 * Gera o rótulo curto da sessão a partir do `cwd`.
 * Em caminhos com o segmento `workspaces`, combina os dois segmentos seguintes com ` · `.
 *
 * @param {string | null | undefined} cwd
 * @returns {string}
 */
export function nomeDaSessao(cwd) {
  if (typeof cwd !== "string") return NOME_PADRAO;

  const segmentos = cwd
    .trim()
    .split(/[/\\]+/)
    .filter(Boolean);

  if (segmentos.length === 0) return NOME_PADRAO;

  const indiceWorkspaces = segmentos.indexOf("workspaces");
  if (indiceWorkspaces !== -1 && indiceWorkspaces + 2 < segmentos.length) {
    return `${segmentos[indiceWorkspaces + 1]} · ${segmentos[indiceWorkspaces + 2]}`;
  }

  return segmentos[segmentos.length - 1];
}
