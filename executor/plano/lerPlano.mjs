// Lê o arquivo do plano e o valida. Erro de leitura ou de JSON vira erro do plano, com o caminho, nunca exceção engolida.

import { readFile } from "node:fs/promises";
import { validarPlano } from "./validarPlano.mjs";

/**
 * @param {string} caminho
 * @param {(caminho: string) => Promise<string>} [ler]
 * @returns {Promise<{ plano: import("./validarPlano.mjs").Plano | null } & ReturnType<typeof validarPlano>>}
 */
export async function lerPlano(caminho, ler = (c) => readFile(c, "utf8")) {
  let texto;
  try {
    texto = await ler(caminho);
  } catch (erro) {
    return { plano: null, valido: false, erros: [`${caminho}: não deu para ler (${erro.code ?? erro.message})`], ondas: null };
  }

  let plano;
  try {
    plano = JSON.parse(texto.replace(/^﻿/, ""));
  } catch (erro) {
    return { plano: null, valido: false, erros: [`${caminho}: JSON inválido (${erro.message})`], ondas: null };
  }

  const resultado = validarPlano(plano);
  return { plano: resultado.valido ? plano : null, ...resultado };
}
