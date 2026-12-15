// O nome do backup de algo que a soulAgents tira do lugar ou sobrescreve. Função pura: o relógio e o disco entram por parâmetro.

/**
 * `<caminho>.antes-da-alma-<data>-<hora>`, com um contador quando esse nome já existe: dois backups nunca colidem,
 * nem rodando duas vezes no mesmo segundo.
 * @param {string} caminho  @param {Date} agora  @param {(caminho: string) => boolean} existe
 */
export function backupName(caminho, agora, existe) {
  const carimbo = agora.toISOString().slice(0, 19).replace("T", "-").replaceAll(":", "");
  const base = `${caminho}.antes-da-alma-${carimbo}`;
  for (let contador = 1; ; contador++) {
    const nome = contador === 1 ? base : `${base}-${contador}`;
    if (!existe(nome)) return nome;
  }
}
