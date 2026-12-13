// O que um comando de terminal lê e escreve, pelo texto dele. É uma aproximação de propósito: serve para contar
// arquivos e avisar, nunca para permitir ou negar. Função pura.

const LEITORES = new Set(["cat", "head", "tail", "less", "more", "nl", "bat", "get-content", "gc", "type"]);
/** Nestes, o primeiro argumento que não é opção é o padrão ou o programa, não um arquivo. */
const LEITORES_COM_PADRAO = new Set(["grep", "egrep", "rg", "sed", "awk", "select-string"]);

const CAMINHO = /^[\w$@{}[\]().:~*?+/\\-]+\.[A-Za-z]\w{0,9}$/;
// O espaço antes separa o redirecionamento da seta de uma função (`a=>a.nome`) num `node -e`.
const REDIRECIONAMENTO = /(?:^|\s)\d?>{1,2}\s*("[^"]+"|'[^']+'|[^\s;|&<>]+)/g;

const semAspas = (texto) => texto.replace(/^(["'])(.*)\1$/s, "$2");
const ehCaminho = (texto) => CAMINHO.test(texto);

/** O corpo de um heredoc é conteúdo, não comando. */
const semHeredoc = (comando) => comando.replace(/(<<-?\s*(["']?)(\w+)\2[^\n]*)\n[\s\S]*?\n[ \t]*\3(?=\s|$)/g, "$1");

/** Separa em comandos simples e palavras, respeitando aspas. */
function comandosSimples(comando) {
  const comandos = [[]];
  for (const [parte] of comando.matchAll(/(?:"(?:\\.|[^"\\])*"|'[^']*'|[^\s;|&"'])+|[;|&\n]/g)) {
    if (/^[;|&\n]$/.test(parte)) comandos.push([]);
    else comandos.at(-1).push(semAspas(parte));
  }
  return comandos;
}

const PALAVRAS_DO_SHELL = new Set(["do", "then", "else", "{", "("]);

function doComandoSimples(palavras) {
  const inicio = palavras.findIndex((p) => !PALAVRAS_DO_SHELL.has(p) && !/^\w+=/.test(p));
  if (inicio < 0) return { lidos: [], escritos: [] };
  const nome = palavras[inicio].replace(/^[({]+/, "").toLowerCase();
  const argumentos = palavras.slice(inicio + 1);
  const comPadrao = LEITORES_COM_PADRAO.has(nome);
  if (!comPadrao && !LEITORES.has(nome)) return { lidos: [], escritos: [] };

  const semOpcoes = argumentos.filter((a) => !a.startsWith("-") && !/^\d+$/.test(a)); // número solto é valor de opção (-A 3)
  const arquivos = (comPadrao ? semOpcoes.slice(1) : semOpcoes).filter(ehCaminho);
  const editaNoLugar = nome === "sed" && argumentos.some((a) => /^(-[a-zA-Z]*i|--in-place)/.test(a));
  return editaNoLugar ? { lidos: [], escritos: arquivos } : { lidos: arquivos, escritos: [] };
}

/** @returns {{ lidos: string[], escritos: string[] }} */
export function arquivosDoComando(comando) {
  const texto = semHeredoc(String(comando ?? ""));
  const escritos = [...texto.matchAll(REDIRECIONAMENTO)].map(([, alvo]) => semAspas(alvo)).filter(ehCaminho);
  const partes = comandosSimples(texto.replace(REDIRECIONAMENTO, " ")).map(doComandoSimples);
  return {
    lidos: partes.flatMap((p) => p.lidos),
    escritos: [...escritos, ...partes.flatMap((p) => p.escritos)],
  };
}
