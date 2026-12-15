// Prepara uma máquina para seguir a soulAgents. O que já existia no lugar (um CLAUDE.md, uma pasta de agentes) não é apagado: vai para
// <nome>.antes-da-alma-<data>-<hora>. Os locais entram por parâmetro (a máquina de verdade, ou uma pasta temporária nos testes).
import { existsSync, mkdirSync, readFileSync, renameSync } from "node:fs";
import { join } from "node:path";
import { writeFile } from "./writeFile.mjs";
import { withImportLine, importLineOf, alreadyImportsStandard } from "./importLine.mjs";
import { linkFolder } from "./linkFolder.mjs";
import { backupName } from "./backupName.mjs";
import { sincronizar } from "./synchronization.mjs";
import { isWorktree } from "./worktree.mjs";

/** @returns {{ feito: string[], sincronizacao: { recusa: string | null, avisos: string[] } }} */
export function instalar(locais, { agora = () => new Date() } = {}) {
  if (isWorktree(locais.soulAgents)) throw new Error(`${locais.soulAgents} é um worktree; instale pela pasta principal da soulAgents.`);

  const guardado = (caminho) => backupName(caminho, agora(), existsSync);
  const feito = [
    ...prepararClaudeMd(locais, guardado),
    ...prepararAgentesDoClaude(locais, guardado),
  ];
  return { feito, sincronizacao: sincronizar(locais) };
}

function guardar(caminho, guardado) {
  const destino = guardado(caminho);
  renameSync(caminho, destino);
  return `guardado ${caminho} em ${destino}`;
}

/**
 * O CLAUDE.md do Claude fora do Orca importa a soulAgents. O de antes da soulAgents (sem importação, em geral o padrão antigo
 * inteiro) é guardado e trocado pela importação; o de quem já usa a soulAgents só ganha a importação certa, como na
 * sincronização, e o que a pessoa escreveu nele fica.
 */
function prepararClaudeMd({ claudeForaDoOrca, fonte, casa }, guardado) {
  const caminho = join(claudeForaDoOrca, "CLAUDE.md");
  const importacao = importLineOf(fonte, casa);
  const atual = existsSync(caminho) ? readFileSync(caminho, "utf8") : null;
  if (atual !== null && alreadyImportsStandard(atual, importacao)) {
    const { texto, mudou } = withImportLine(atual, importacao);
    if (!mudou) return [];
    writeFile(caminho, texto);
    return [`${caminho} importa ${fonte}`];
  }
  const feito = atual === null ? [] : [guardar(caminho, guardado)];
  mkdirSync(claudeForaDoOrca, { recursive: true });
  writeFile(caminho, `${importacao}\n`);
  return [...feito, `${caminho} importa ${fonte}`];
}

function prepararAgentesDoClaude({ claudeForaDoOrca, agentesDoClaude }, guardado) {
  const link = join(claudeForaDoOrca, "agents");
  const feito = linkFolder(link, agentesDoClaude, guardado(link));
  return feito ? [feito] : [];
}
