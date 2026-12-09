// Prepara uma máquina para seguir a alma. Roda uma vez por máquina (e de novo quando quiser; não estraga nada):
//
//   node instalar.mjs                          instala tudo
//   node instalar.mjs --projetos C:\Projetos   e liga o kernel do HM Orbit em todo projeto abaixo dessa pasta
//   node instalar.mjs --sem-orbit              sem o HM Orbit
//
// O que já existia no lugar (um CLAUDE.md, uma pasta de agentes, a configuração do OpenCode) não é apagado:
// vai para <nome>.antes-da-alma-<data>-<hora>. Depois disso, a sincronização roda sozinha a cada sessão do Claude.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { ehDaAlma } from "./padroes/configuracaoDoOpencode.mjs";
import { AGENTES_DO_CLAUDE, ALMA, CASA, CLAUDE_FORA_DO_ORCA, ESTE_SCRIPT, FONTE, OPENCODE } from "./padroes/destinos.mjs";
import { comImportacao, importacaoDe, jaImportaOPadrao } from "./padroes/importacao.mjs";
import { ligarPasta } from "./padroes/ligarPasta.mjs";
import { nomeDoBackup } from "./padroes/nomeDoBackup.mjs";
import { instalarOrbit, ligarOrbitEm } from "./padroes/orbit.mjs";
import { ehWorktree } from "./padroes/worktree.mjs";

const guardado = (caminho) => nomeDoBackup(caminho, new Date(), existsSync);

function guardar(caminho) {
  const destino = guardado(caminho);
  renameSync(caminho, destino);
  return `guardado ${caminho} em ${destino}`;
}

/**
 * O CLAUDE.md do Claude fora do Orca importa a alma. O de antes da alma (sem importação, em geral o padrão antigo
 * inteiro) é guardado e trocado pela importação; o de quem já usa a alma só ganha a importação certa, como na
 * sincronização, e o que a pessoa escreveu nele fica.
 */
function prepararClaudeMd() {
  const caminho = join(CLAUDE_FORA_DO_ORCA, "CLAUDE.md");
  const importacao = importacaoDe(FONTE, CASA);
  const atual = existsSync(caminho) ? readFileSync(caminho, "utf8") : null;
  if (atual !== null && jaImportaOPadrao(atual, importacao)) {
    const { texto, mudou } = comImportacao(atual, importacao);
    if (!mudou) return [];
    writeFileSync(caminho, texto, "utf8");
    return [`${caminho} importa ${FONTE}`];
  }
  const feito = atual === null ? [] : [guardar(caminho)];
  mkdirSync(CLAUDE_FORA_DO_ORCA, { recursive: true });
  writeFileSync(caminho, `${importacao}\n`, "utf8");
  return [...feito, `${caminho} importa ${FONTE}`];
}

function prepararAgentesDoClaude() {
  const link = join(CLAUDE_FORA_DO_ORCA, "agents");
  const feito = ligarPasta(link, AGENTES_DO_CLAUDE, guardado(link));
  return feito ? [feito] : [];
}

/** Só onde o OpenCode está instalado. A configuração e os agentes que não são da alma são guardados. */
function prepararOpencode() {
  if (!existsSync(OPENCODE.pasta)) return [];
  const feito = [];
  if (existsSync(OPENCODE.configuracao) && !ehDaAlma(readFileSync(OPENCODE.configuracao, "utf8"))) {
    feito.push(guardar(OPENCODE.configuracao));
  }
  const ligada = ligarPasta(OPENCODE.agentes, OPENCODE.agentesDaAlma, guardado(OPENCODE.agentes));
  if (ligada) feito.push(ligada);
  return feito;
}

function sincronizar() {
  const resultado = spawnSync(process.execPath, [ESTE_SCRIPT], { encoding: "utf8" });
  if (resultado.status !== 0) throw new Error(`a sincronização falhou:\n${resultado.stderr}`);
  return resultado.stdout.trim();
}

function lerArgumentos(argv) {
  const projetos = argv.indexOf("--projetos");
  if (projetos !== -1 && !argv[projetos + 1]) throw new Error("--projetos precisa da pasta, ex.: --projetos C:\\Projetos");
  return { semOrbit: argv.includes("--sem-orbit"), projetos: projetos === -1 ? null : argv[projetos + 1] };
}

try {
  if (ehWorktree(ALMA)) throw new Error(`${ALMA} é um worktree; instale pela pasta principal da alma.`);
  const { semOrbit, projetos } = lerArgumentos(process.argv.slice(2));
  if (projetos !== null && !existsSync(projetos)) throw new Error(`a pasta ${projetos} não existe`);

  const feito = [...prepararClaudeMd(), ...prepararAgentesDoClaude(), ...prepararOpencode()];
  if (!semOrbit) feito.push(instalarOrbit(ALMA, CASA));
  if (projetos !== null) feito.push(ligarOrbitEm(projetos) ?? `${join(projetos, ".orbit")} já existia`);
  const sincronizado = sincronizar();

  const lista = feito.filter(Boolean);
  console.log(lista.length > 0 ? `\nAlma instalada a partir de ${dirname(FONTE)}:\n- ${lista.join("\n- ")}` : `\nA alma já estava instalada a partir de ${dirname(FONTE)}.`);
  if (sincronizado) console.log(`\n${sincronizado}`);
} catch (erro) {
  console.error(`\nA instalação parou: ${erro.message}`);
  process.exitCode = 1;
}
