// Lê o arquivo de um agente e o valida. Erro de leitura vira erro do agente, com o caminho, nunca exceção engolida.

import { readFile } from "node:fs/promises";
import { basename, extname } from "node:path";
import { validarAgente } from "./validarAgente.mjs";

/**
 * @param {string} caminho
 * @param {(caminho: string) => Promise<string>} [ler]
 * @returns {Promise<ReturnType<typeof validarAgente>>}
 */
export async function lerAgente(caminho, ler = (c) => readFile(c, "utf8")) {
  let texto;
  try {
    texto = await ler(caminho);
  } catch (erro) {
    return { valido: false, erros: [`${caminho}: não deu para ler (${erro.code ?? erro.message})`], agente: null };
  }
  const resultado = validarAgente(texto, basename(caminho, extname(caminho)));
  return { ...resultado, erros: resultado.erros.map((erro) => `${caminho}: ${erro}`) };
}
