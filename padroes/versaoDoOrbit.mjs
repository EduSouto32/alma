// O HM Orbit instalado está na versão que a alma fixou? Função pura: as versões entram por parâmetro.

/**
 * @param {string | null} fixada o conteúdo de orbit/versao, ou null sem ele
 * @param {string | null} head o .git/HEAD do Orbit instalado, ou null quando ele não está instalado
 * @returns {string | null} o aviso, ou null quando está tudo certo (ou não há o que comparar)
 */
export function avisoDaVersaoDoOrbit(fixada, head) {
  if (fixada === null || head === null) return null;
  const esperada = fixada.trim();
  const instalada = head.trim();
  if (instalada === esperada) return null;
  const onde = instalada.startsWith("ref:") ? `no branch ${instalada.replace(/^ref:\s*refs\/heads\//, "")}` : `em ${instalada.slice(0, 7)}`;
  return `HM Orbit instalado ${onde}, mas a alma fixa ${esperada.slice(0, 7)}. Rode node instalar.mjs na alma.`;
}
