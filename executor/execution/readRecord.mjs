// Lê o registro de uma execução a partir de <pasta>/execucao.json.

import { readFile } from "node:fs/promises";
import path from "node:path";
import { roleExists } from "../plan/roles.mjs";
import { ExecutionError } from "./executionError.mjs";
import { stateExists } from "./partState.mjs";
import { RECORD_FILE } from "./executionRecord.mjs";

function ehObjeto(valor) {
  return typeof valor === "object" && valor !== null && !Array.isArray(valor);
}

function textoPreenchido(valor) {
  return typeof valor === "string" && valor.trim() !== "";
}

/**
 * Lê e interpreta `<pasta>/execucao.json`; falha de leitura, JSON quebrado ou forma inválida lança ExecutionError com o caminho.
 * @param {string} pasta
 * @returns {Promise<import("./executionRecord.mjs").RegistroDaExecucao>}
 */
export async function readRecord(pasta) {
  if (!textoPreenchido(pasta)) {
    throw new ExecutionError("pasta inválida: informe o caminho da pasta da execução");
  }

  const caminho = path.join(pasta, RECORD_FILE);
  let texto;
  try {
    texto = await readFile(caminho, "utf8");
  } catch (erro) {
    throw new ExecutionError(`${caminho}: não deu para ler (${erro.code ?? erro.message})`, { cause: erro });
  }

  let registro;
  try {
    registro = JSON.parse(texto.replace(/^\uFEFF/, ""));
  } catch (erro) {
    throw new ExecutionError(`${caminho}: JSON inválido (${erro.message})`, { cause: erro });
  }

  if (!ehObjeto(registro) || !textoPreenchido(registro.id) || !Array.isArray(registro.partes)) {
    throw new ExecutionError(`${caminho}: registro de execução inválido`);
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
      throw new ExecutionError(`${caminho}: ${onde} inválida`);
    }
    if (!textoPreenchido(parte.id)) {
      throw new ExecutionError(`${caminho}: ${onde}.id inválido`);
    }
    if (idsVistos.has(parte.id)) {
      throw new ExecutionError(`${caminho}: ${onde}.id repetido (${JSON.stringify(parte.id)})`);
    }
    idsVistos.add(parte.id);
    if (typeof parte.papel !== "string" || !roleExists(parte.papel)) {
      throw new ExecutionError(`${caminho}: ${onde}.papel inválido (${JSON.stringify(parte.papel)})`);
    }
    if (!stateExists(parte.estado)) {
      throw new ExecutionError(`${caminho}: ${onde}.estado inválido (${JSON.stringify(parte.estado)})`);
    }
  }
}
