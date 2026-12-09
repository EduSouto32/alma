// Prepara uma máquina para seguir a alma. O que já existia no lugar (um CLAUDE.md, uma pasta de agentes, a
// configuração do OpenCode) não é apagado: vai para <nome>.antes-da-alma-<data>-<hora>. Os locais e o Orbit entram
// por parâmetro (a máquina de verdade, ou uma pasta temporária nos testes).
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ehDaAlma } from "./configuracaoDoOpencode.mjs";
import { comImportacao, importacaoDe, jaImportaOPadrao } from "./importacao.mjs";
import { ligarOrbitEm } from "./ligarOrbit.mjs";
import { ligarPasta } from "./ligarPasta.mjs";
import { nomeDoBackup } from "./nomeDoBackup.mjs";
import { sincronizar } from "./sincronizacao.mjs";
import { ehWorktree } from "./worktree.mjs";

/**
 * @param {{ semOrbit: boolean, projetos: string | null, instalarOrbit?: (alma: string, casa: string) => string }} opcoes
 * @returns {{ feito: string[], sincronizacao: { recusa: string | null, avisos: string[] } }}
 */
export function instalar(locais, { semOrbit, projetos, instalarOrbit, agora = () => new Date() }) {
  if (ehWorktree(locais.alma)) throw new Error(`${locais.alma} é um worktree; instale pela pasta principal da alma.`);
  if (projetos !== null && !existsSync(projetos)) throw new Error(`a pasta ${projetos} não existe`);
  if (!semOrbit && !instalarOrbit) throw new Error("falta quem instale o Orbit");

  const guardado = (caminho) => nomeDoBackup(caminho, agora(), existsSync);
  const feito = [
    ...prepararClaudeMd(locais, guardado),
    ...prepararAgentesDoClaude(locais, guardado),
    ...prepararOpencode(locais, guardado),
  ];
  if (!semOrbit) feito.push(instalarOrbit(locais.alma, locais.casa));
  if (projetos !== null) feito.push(ligarOrbitEm(projetos) ?? `${join(projetos, ".orbit")} já existia`);
  return { feito, sincronizacao: sincronizar(locais) };
}

function guardar(caminho, guardado) {
  const destino = guardado(caminho);
  renameSync(caminho, destino);
  return `guardado ${caminho} em ${destino}`;
}

/**
 * O CLAUDE.md do Claude fora do Orca importa a alma. O de antes da alma (sem importação, em geral o padrão antigo
 * inteiro) é guardado e trocado pela importação; o de quem já usa a alma só ganha a importação certa, como na
 * sincronização, e o que a pessoa escreveu nele fica.
 */
function prepararClaudeMd({ claudeForaDoOrca, fonte, casa }, guardado) {
  const caminho = join(claudeForaDoOrca, "CLAUDE.md");
  const importacao = importacaoDe(fonte, casa);
  const atual = existsSync(caminho) ? readFileSync(caminho, "utf8") : null;
  if (atual !== null && jaImportaOPadrao(atual, importacao)) {
    const { texto, mudou } = comImportacao(atual, importacao);
    if (!mudou) return [];
    writeFileSync(caminho, texto, "utf8");
    return [`${caminho} importa ${fonte}`];
  }
  const feito = atual === null ? [] : [guardar(caminho, guardado)];
  mkdirSync(claudeForaDoOrca, { recursive: true });
  writeFileSync(caminho, `${importacao}\n`, "utf8");
  return [...feito, `${caminho} importa ${fonte}`];
}

function prepararAgentesDoClaude({ claudeForaDoOrca, agentesDoClaude }, guardado) {
  const link = join(claudeForaDoOrca, "agents");
  const feito = ligarPasta(link, agentesDoClaude, guardado(link));
  return feito ? [feito] : [];
}

/** Só onde o OpenCode está instalado. A configuração e os agentes que não são da alma são guardados. */
function prepararOpencode({ opencode }, guardado) {
  if (!existsSync(opencode.pasta)) return [];
  const feito = [];
  if (existsSync(opencode.configuracao) && !ehDaAlma(readFileSync(opencode.configuracao, "utf8"))) {
    feito.push(guardar(opencode.configuracao, guardado));
  }
  const ligada = ligarPasta(opencode.agentes, opencode.agentesDaAlma, guardado(opencode.agentes));
  if (ligada) feito.push(ligada);
  return feito;
}
