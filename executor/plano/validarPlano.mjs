// Confere um plano de execução contra as regras do fluxo com agentes do CLAUDE.md e devolve todos os erros de uma vez.
// Função pura: recebe o plano já lido do JSON.

import { motivoDeCaminhoInvalido, caminhosSeSobrepoem } from "./caminhoDaParte.mjs";
import { acharCiclo, antecessores, podemRodarJuntas, ondasDoPlano } from "./dependenciasDoPlano.mjs";
import { PAPEIS, papelExiste } from "./papeis.mjs";

export const FORMATO_ATUAL = 1;
/** "A tarefa vai curta, em até ~15 linhas." */
export const MAXIMO_DE_LINHAS_DA_TAREFA = 15;
/** "No máximo 3 caminhos de partida." */
export const MAXIMO_DE_CAMINHOS_DE_PARTIDA = 3;

const CAMPOS_DO_PLANO = ["formato", "objetivo", "check", "partes"];
const CAMPOS_DA_PARTE = ["id", "papel", "tarefa", "pronto", "arquivos", "partida", "dependeDe", "revisar"];
const FORMA_DO_ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/**
 * @typedef {{
 *   id: string, papel: string, tarefa: string, pronto: string,
 *   arquivos?: string[], partida?: string[], dependeDe?: string[], revisar?: boolean
 * }} Parte
 * @typedef {{ formato: number, objetivo: string, check: string, partes: Parte[] }} Plano
 */

/**
 * @param {unknown} plano
 * @returns {{ valido: true, erros: [], ondas: string[][] } | { valido: false, erros: string[], ondas: null }}
 */
export function validarPlano(plano) {
  const erros = [];

  if (!ehObjeto(plano)) return invalido(["o plano tem que ser um objeto JSON"]);

  erros.push(...camposDesconhecidos(plano, CAMPOS_DO_PLANO, "plano"));
  if (plano.formato !== FORMATO_ATUAL) {
    erros.push(`plano.formato: esperado ${FORMATO_ATUAL}, veio ${JSON.stringify(plano.formato)}`);
  }
  if (!textoPreenchido(plano.objetivo)) erros.push("plano.objetivo: escreva o objetivo da entrega");
  if (!textoPreenchido(plano.check)) erros.push("plano.check: diga o comando de check do projeto (o que a CI rodaria)");

  if (!Array.isArray(plano.partes) || plano.partes.length === 0) {
    erros.push("plano.partes: o plano precisa de ao menos uma parte");
    return invalido(erros);
  }

  plano.partes.forEach((parte, indice) => erros.push(...errosDaParte(parte, indice)));
  erros.push(...idsRepetidos(plano.partes));
  if (erros.length > 0) return invalido(erros);

  // Daqui para baixo, toda parte tem forma válida e id único.
  const partes = plano.partes.map((parte) => ({ ...parte, dependeDe: parte.dependeDe ?? [], arquivos: parte.arquivos ?? [] }));
  erros.push(...dependenciasInexistentes(partes));
  if (erros.length > 0) return invalido(erros);

  const ciclo = acharCiclo(partes);
  if (ciclo) return invalido([`dependeDe forma um ciclo: ${ciclo.join(" → ")}`]);

  erros.push(...arquivosDivididosEntrePartesParalelas(partes));
  if (erros.length > 0) return invalido(erros);

  return { valido: true, erros: [], ondas: ondasDoPlano(partes) };
}

function errosDaParte(parte, indice) {
  const onde = `partes[${indice}]`;
  if (!ehObjeto(parte)) return [`${onde}: cada parte tem que ser um objeto`];

  const nome = typeof parte.id === "string" ? `parte "${parte.id}"` : onde;
  const erros = camposDesconhecidos(parte, CAMPOS_DA_PARTE, nome);

  if (typeof parte.id !== "string" || !FORMA_DO_ID.test(parte.id)) {
    erros.push(`${onde}.id: use minúsculas, números e hífens (ex.: "dominio-do-pedido")`);
  }

  if (!papelExiste(parte.papel)) {
    erros.push(`${nome}.papel: ${JSON.stringify(parte.papel)} não existe; use ${Object.keys(PAPEIS).join(", ")}`);
  }

  if (!textoPreenchido(parte.tarefa)) {
    erros.push(`${nome}.tarefa: escreva a tarefa`);
  } else {
    const linhas = parte.tarefa.trim().split(/\r?\n/).length;
    if (linhas > MAXIMO_DE_LINHAS_DA_TAREFA) {
      erros.push(`${nome}.tarefa: ${linhas} linhas; a tarefa vai em até ${MAXIMO_DE_LINHAS_DA_TAREFA}, e o resto o agente descobre no código`);
    }
  }

  if (!textoPreenchido(parte.pronto)) erros.push(`${nome}.pronto: diga o critério de pronto`);

  erros.push(...errosDeListaDeCaminhos(parte.arquivos, `${nome}.arquivos`));
  erros.push(...errosDeListaDeCaminhos(parte.partida, `${nome}.partida`));
  if (Array.isArray(parte.partida) && parte.partida.length > MAXIMO_DE_CAMINHOS_DE_PARTIDA) {
    erros.push(`${nome}.partida: ${parte.partida.length} caminhos; no máximo ${MAXIMO_DE_CAMINHOS_DE_PARTIDA}`);
  }

  if (parte.dependeDe !== undefined && (!Array.isArray(parte.dependeDe) || parte.dependeDe.some((id) => typeof id !== "string"))) {
    erros.push(`${nome}.dependeDe: uma lista de ids de partes`);
  } else if (parte.dependeDe?.includes(parte.id)) {
    erros.push(`${nome}.dependeDe: a parte não pode depender de si mesma`);
  }

  if (parte.revisar !== undefined && typeof parte.revisar !== "boolean") {
    erros.push(`${nome}.revisar: true ou false`);
  }

  if (papelExiste(parte.papel)) erros.push(...errosDoPapel(parte, nome));
  return erros;
}

/** Quem escreve declara os arquivos que são dele; quem só lê não declara arquivo nem passa por revisão. */
function errosDoPapel(parte, nome) {
  const papel = PAPEIS[parte.papel];
  if (parte.arquivos !== undefined && !Array.isArray(parte.arquivos)) return []; // a forma já foi apontada
  const quantosArquivos = parte.arquivos?.length ?? 0;
  if (papel.escreve) {
    const erros = [];
    if (quantosArquivos === 0) {
      erros.push(`${nome}.arquivos: o papel "${parte.papel}" escreve; liste os arquivos ou pastas que são desta parte`);
    }
    if (papel.revisaoObrigatoria && parte.revisar !== true) {
      erros.push(`${nome}.revisar: no papel "${parte.papel}" um erro perde dados; o diff passa pelo revisor (revisar: true)`);
    }
    return erros;
  }
  const erros = [];
  if (quantosArquivos > 0) erros.push(`${nome}.arquivos: o papel "${parte.papel}" só lê; tire os arquivos`);
  if (parte.revisar === true) erros.push(`${nome}.revisar: o papel "${parte.papel}" só lê; não há diff para revisar`);
  return erros;
}

function errosDeListaDeCaminhos(lista, onde) {
  if (lista === undefined) return [];
  if (!Array.isArray(lista)) return [`${onde}: uma lista de caminhos`];
  return lista.flatMap((caminho, indice) => {
    const motivo = motivoDeCaminhoInvalido(caminho);
    return motivo ? [`${onde}[${indice}]: ${JSON.stringify(caminho)}: ${motivo}`] : [];
  });
}

function idsRepetidos(partes) {
  const vistos = new Set();
  const repetidos = new Set();
  for (const parte of partes) {
    if (typeof parte?.id !== "string") continue;
    if (vistos.has(parte.id)) repetidos.add(parte.id);
    vistos.add(parte.id);
  }
  return [...repetidos].map((id) => `parte "${id}": id repetido`);
}

function dependenciasInexistentes(partes) {
  const ids = new Set(partes.map((parte) => parte.id));
  return partes.flatMap((parte) =>
    parte.dependeDe.filter((id) => !ids.has(id)).map((id) => `parte "${parte.id}".dependeDe: não existe parte "${id}"`),
  );
}

/** "Partes em paralelo nunca mexem nos mesmos arquivos": vale para quaisquer duas que podem rodar juntas, não só na mesma onda. */
function arquivosDivididosEntrePartesParalelas(partes) {
  const mapa = antecessores(partes);
  const erros = [];
  for (let i = 0; i < partes.length; i++) {
    for (let j = i + 1; j < partes.length; j++) {
      const [a, b] = [partes[i], partes[j]];
      if (!podemRodarJuntas(a.id, b.id, mapa)) continue;
      const comum = a.arquivos.find((x) => b.arquivos.some((y) => caminhosSeSobrepoem(x, y)));
      if (comum) {
        erros.push(
          `partes "${a.id}" e "${b.id}" podem rodar juntas e as duas tocam ${JSON.stringify(comum)}; ` +
            `separe os arquivos ou ponha uma em dependeDe da outra`,
        );
      }
    }
  }
  return erros;
}

function camposDesconhecidos(objeto, conhecidos, onde) {
  return Object.keys(objeto)
    .filter((campo) => !conhecidos.includes(campo))
    .map((campo) => `${onde}.${campo}: campo desconhecido; os campos são ${conhecidos.join(", ")}`);
}

function ehObjeto(valor) {
  return typeof valor === "object" && valor !== null && !Array.isArray(valor);
}

function textoPreenchido(valor) {
  return typeof valor === "string" && valor.trim() !== "";
}

function invalido(erros) {
  return { valido: false, erros, ondas: null };
}
