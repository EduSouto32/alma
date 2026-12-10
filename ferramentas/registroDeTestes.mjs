// O registro de cada rodada de testes no container: a saída inteira, com um cabeçalho que diz o que rodou, sobre qual
// código e com que resultado. É a prova que o orquestrador lê, no lugar de rodar tudo de novo. Fica fora do projeto,
// onde os agentes da NVIDIA não escrevem.
import { mkdirSync, readFileSync, readdirSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { gravarArquivo } from "../padroes/gravarArquivo.mjs";

const MARCA = "# alma-testes ";

export const pastaDosRegistros = () => join(tmpdir(), "alma-testes", "registros");

const mesmoCaminho = (a, b) => resolve(a).toLowerCase() === resolve(b).toLowerCase();

/** @returns {string} o caminho do registro */
export function gravarRegistro(dados, saida, pasta = pastaDosRegistros()) {
  mkdirSync(pasta, { recursive: true });
  const nome = `${dados.quando.replace(/[:.]/g, "-")}-${dados.pilha ?? "erro"}-${process.pid}.log`;
  const caminho = join(pasta, nome);
  gravarArquivo(caminho, `${MARCA}${JSON.stringify(dados)}\n${saida}`);
  return caminho;
}

/** O cabeçalho de um registro, ou null se o arquivo não é um registro da alma. */
export function lerCabecalho(caminho) {
  const texto = readFileSync(caminho, "utf8");
  if (!texto.startsWith(MARCA)) return null;
  return JSON.parse(texto.slice(MARCA.length, texto.indexOf("\n")));
}

/** Os registros de um projeto gravados a partir de um instante, do mais antigo para o mais novo. */
export function registrosDesde(projeto, desde, pasta = pastaDosRegistros()) {
  let nomes;
  try {
    nomes = readdirSync(pasta);
  } catch (erro) {
    if (erro.code === "ENOENT") return [];
    throw erro;
  }
  return nomes
    .filter((nome) => nome.endsWith(".log"))
    .map((nome) => join(pasta, nome))
    .filter((caminho) => statSync(caminho).mtimeMs >= desde.getTime())
    .map((caminho) => ({ caminho, dados: lerCabecalho(caminho) }))
    .filter(({ dados }) => dados && mesmoCaminho(dados.projeto, projeto))
    .sort((a, b) => a.dados.quando.localeCompare(b.dados.quando));
}
