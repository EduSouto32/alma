// O texto de cada cópia: o CLAUDE.md inteiro, com um aviso no topo e, se instaladas, as leis do HM Orbit no fim
// (os outros agentes não têm o gancho que injeta essas leis no Claude). Funções puras.
import { assinaturaDe } from "./assinatura.mjs";

/** O começo da primeira linha de toda cópia gerada; depois dele vem a assinatura do conteúdo. */
export const MARCA = "<!-- padroes:gerado";

const semBom = (texto) => texto.replace(/^﻿/, "");

/**
 * @param {string} fonte o conteúdo do CLAUDE.md  @param {string} agente o nome do agente que recebe
 * @param {string | null} regrasDoOrbit o ORBIT.md, ou null quando o Orbit não está instalado
 */
export function montarCopia(fonte, agente, regrasDoOrbit = null) {
  const aviso = [
    `<!-- Cópia para ${agente}, gerada a partir do CLAUDE.md do repositório alma por padroes/sincronizar.mjs.`,
    "     Não edite aqui: edite o CLAUDE.md da alma, e a próxima sessão do Claude atualiza esta cópia. -->",
    "",
    `> Estas são as instruções globais do usuário, as mesmas de todos os agentes que ele usa. Onde o texto falar de`,
    `> ferramentas que só o Claude tem (agentes em \`~/.claude/agents\`, skills com \`/\`), ignore essa parte; o resto vale igual para você.`,
    "",
  ].join("\n");
  const copia = `${aviso}\n${semBom(fonte)}`;
  const origem = "<!-- Leis do HM Orbit (MIT, github.com/rodrigohighermind/highermind-skills), copiadas de ~/.claude/hooks/hm-orbit/ORBIT.md. -->";
  const corpo = regrasDoOrbit === null ? copia : `${copia.trimEnd()}\n\n---\n\n${origem}\n\n${semBom(regrasDoOrbit)}`;
  return `${MARCA} ${assinaturaDe(corpo)} -->\n${corpo}`;
}

/** A linha do CLAUDE.md que importa o que é só da pessoa. O Claude resolve sozinho; nas cópias, ela vira o texto. */
export const IMPORTACAO_DO_EU = "@EU.md";

/**
 * O CLAUDE.md com o EU.md no lugar da linha que o importa, para os agentes que não sabem importar.
 * @param {string} fonte  @param {string | null} eu o EU.md, ou null quando ele não existe (a linha some)
 */
export function comEu(fonte, eu) {
  const linha = new RegExp(`^${IMPORTACAO_DO_EU.replace(".", "\\.")}[ \\t]*\\r?$`, "m");
  return fonte.replace(linha, () => (eu === null ? "" : semBom(eu).trim()));
}

/**
 * Pode sobrescrever? Só um arquivo que não existe, que este script gerou, ou que é uma cópia antiga do próprio
 * CLAUDE.md. Um arquivo escrito à mão com outro conteúdo é preservado. Quem sobrescreve uma cópia antiga sem a marca
 * guarda um backup antes (ela pode ter um trecho acrescentado à mão).
 */
export function podeSobrescrever(atual, fonte) {
  if (atual === null) return true;
  if (atual.includes(MARCA)) return true;
  return corpo(atual).startsWith(corpo(fonte).slice(0, TAMANHO_MINIMO));
}

const corpo = (texto) => semBom(texto).replace(/\r\n/g, "\n").replace(/^# (AGENTS|GEMINI|QWEN|CLAUDE)\.md\n/, "").trim();

/** Menos que isto não é o padrão: é um CLAUDE.md truncado ou um checkout no meio de um merge. */
const TAMANHO_MINIMO = 200;

/**
 * A fonte serve para sincronizar? Vazia ou curta, ela apagaria o padrão de todas as cópias e, como todo texto começa
 * com "", deixaria sobrescrever qualquer arquivo escrito à mão.
 */
export const fonteSuficiente = (fonte) => corpo(fonte).length >= TAMANHO_MINIMO;
