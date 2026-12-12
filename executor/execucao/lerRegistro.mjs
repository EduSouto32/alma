// Lê o registro de uma execução a partir de <pasta>/execucao.json.

import { readFile } from "node:fs/promises";
import path from "node:path";
import { papelExiste } from "../plano/papeis.mjs";
import { ErroDeExecucao } from "./erroDeExecucao.mjs";
import { estadoExiste } from "./estadoDaParte.mjs";
import { ARQUIVO_DO_REGISTRO } from "./registroDaExecucao.mjs";

function ehObjeto(valor) {
  return typeof valor === "object" && valor !== null && !Array.isArray(valor);
}

function textoPreenchido(valor) {
  return typeof valor === "string" && valor.trim() !== "";
}

/**
 * Lê e interpreta `<pasta>/execucao.json`; falha de leitura, JSON quebrado ou forma inválida lança ErroDeExecucao com o caminho.
 * @param {string} pasta
 * @returns {Promise<import("./registroDaExecucao.mjs").RegistroDaExecucao>}
 */
export async function lerRegistro(pasta) {
  if (!textoPreenchido(pasta)) {
    throw new ErroDeExecucao("pasta inválida: informe o caminho da pasta da execução");
  }

  const caminho = path.join(pasta, ARQUIVO_DO_REGISTRO);
  let texto;
  try {
    texto = await readFile(caminho, "utf8");
  } catch (erro) {
    throw new ErroDeExecucao(`${caminho}: não deu para ler (${erro.code ?? erro.message})`, { cause: erro });
  }

  let registro;
  try {
    registro = JSON.parse(texto.replace(/^\uFEFF/, ""));
  } catch (erro) {
    throw new ErroDeExecucao(`${caminho}: JSON inválido (${erro.message})`, { cause: erro });
  }

  if (!ehObjeto(registro) || !textoPreenchido(registro.id) || !Array.isArray(registro.partes)) {
    throw new ErroDeExecucao(`${caminho}: registro de execução inválido`);
  }

  validarPartes(registro.partes, caminho);

  return registro;
}

function validarPartes(partes, caminho) {
  const idsVistos = new Set();
  for (let indice = 0; indice < partes.length; indice++) {
    const parte = partes[indice];
    const onde = `partes[${indice}]`;
    if (!ehObjeto(parte)) {
      throw new ErroDeExecucao(`${caminho}: ${onde} inválida`);
    }
    if (!textoPreenchido(parte.id)) {
      throw new ErroDeExecucao(`${caminho}: ${onde}.id inválido`);
    }
    if (idsVistos.has(parte.id)) {
      throw new ErroDeExecucao(`${caminho}: ${onde}.id repetido (${JSON.stringify(parte.id)})`);
    }
    idsVistos.add(parte.id);
    if (typeof parte.papel !== "string" || !papelExiste(parte.papel)) {
      throw new ErroDeExecucao(`${caminho}: ${onde}.papel inválido (${JSON.stringify(parte.papel)})`);
    }
    if (!estadoExiste(parte.estado)) {
      throw new ErroDeExecucao(`${caminho}: ${onde}.estado inválido (${JSON.stringify(parte.estado)})`);
    }
  }
}
