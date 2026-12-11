// Mescla uma pasta de memória (um .md por fato + MEMORY.md) dentro de outra, sem perder nada.
import { existsSync, mkdirSync, readFileSync, readdirSync } from "node:fs";
import { extname, join, relative } from "node:path";
import { gravarArquivo } from "./gravarArquivo.mjs";
import { comLinhaDeConflito, mesclarIndice } from "./indiceDeMemoria.mjs";

const INDICE = "MEMORY.md";

/**
 * Copia o conteúdo de `origem` para `destino` (a origem não é alterada). Mesmo nome e mesmo conteúdo: um só.
 * Mesmo nome e conteúdo diferente: os dois ficam, o que chegou com o sufixo `.conflito-<n>` antes da extensão, e o
 * MEMORY.md do destino ganha uma linha para ele. Entrada que não é arquivo nem pasta (um link) não é seguida.
 * Toda escrita vai para um temporário e troca o definitivo. Rodar de novo com a mesma origem não muda nada.
 * @returns {{ mudou: boolean, conflitos: string[], ignorados: string[] }} caminhos criados com sufixo e caminhos de origem não mesclados
 */
export function mesclarPastaDeMemoria(origem, destino) {
  const resultado = { mudou: false, conflitos: [], ignorados: [], pares: [] };
  mesclarDentro(origem, destino, destino, resultado);
  if (resultado.pares.length > 0) registrarConflitos(destino, resultado);
  const { pares, ...publico } = resultado;
  return publico;
}

function mesclarDentro(origem, destino, raiz, resultado) {
  mkdirSync(destino, { recursive: true });
  for (const entrada of readdirSync(origem, { withFileTypes: true })) {
    const deOrigem = join(origem, entrada.name);
    const deDestino = join(destino, entrada.name);
    if (entrada.isDirectory()) mesclarDentro(deOrigem, deDestino, raiz, resultado);
    else if (entrada.isFile()) mesclarArquivo(deOrigem, deDestino, entrada.name, raiz, resultado);
    else resultado.ignorados.push(deOrigem);
  }
}

function mesclarArquivo(deOrigem, deDestino, nome, raiz, resultado) {
  const chegou = readFileSync(deOrigem);
  if (!existsSync(deDestino)) {
    gravarArquivo(deDestino, chegou);
    resultado.mudou = true;
    return;
  }
  const atual = readFileSync(deDestino);
  if (atual.equals(chegou)) return;
  if (nome === INDICE) {
    const mesclado = mesclarIndice(atual.toString("utf8"), chegou.toString("utf8"));
    if (mesclado !== atual.toString("utf8")) {
      gravarArquivo(deDestino, mesclado);
      resultado.mudou = true;
    }
    return;
  }
  const extensao = extname(nome);
  const base = deDestino.slice(0, deDestino.length - extensao.length);
  for (let n = 1; ; n++) {
    const candidato = `${base}.conflito-${n}${extensao}`;
    if (!existsSync(candidato)) {
      gravarArquivo(candidato, chegou);
      resultado.mudou = true;
      resultado.conflitos.push(candidato);
      resultado.pares.push({ original: deDestino, conflito: candidato, raiz });
      return;
    }
    if (readFileSync(candidato).equals(chegou)) return;
  }
}

/** Um conflito só existe se o MEMORY.md da pasta (que é o que o agente lê) também souber dele. */
function registrarConflitos(destino, resultado) {
  const indice = join(destino, INDICE);
  let texto = existsSync(indice) ? readFileSync(indice, "utf8") : "";
  for (const { original, conflito, raiz } of resultado.pares) {
    texto = comLinhaDeConflito(texto, relativo(raiz, original), relativo(raiz, conflito));
  }
  gravarArquivo(indice, texto);
}

const relativo = (raiz, caminho) => relative(raiz, caminho).replaceAll("\\", "/");
