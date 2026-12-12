// Grava o registro da execução em <pasta>/execucao.json de forma atômica (temporário na mesma pasta com fsync + rename).
// Quem chama serializa as gravações (um escritor por execução).

import { randomBytes } from "node:crypto";
import { mkdir, open, rename, rm } from "node:fs/promises";
import path from "node:path";
import { setTimeout as esperarPadrao } from "node:timers/promises";
import { ErroDeExecucao } from "./erroDeExecucao.mjs";
import { ARQUIVO_DO_REGISTRO } from "./registroDaExecucao.mjs";

const MAXIMO_DE_TENTATIVAS_DE_RENAME = 5;
const ESPERA_DO_RENAME_MS = 20;
const CODIGOS_TRANSITORIOS_DE_RENAME = new Set(["EPERM", "EBUSY", "EACCES"]);

const FS_PADRAO = Object.freeze({
  mkdir,
  open,
  rename,
  rm,
  esperar: esperarPadrao,
});

/**
 * @typedef {{
 *   mkdir?: typeof mkdir,
 *   open?: typeof open,
 *   rename?: typeof rename,
 *   rm?: typeof rm,
 *   esperar?: (ms: number) => Promise<void>,
 * }} OperacoesDeFs
 */

/**
 * Grava o registro em `<pasta>/execucao.json` com fsync no temporário e troca atômica por rename; na falha, remove o temporário.
 * @param {string} pasta
 * @param {import("./registroDaExecucao.mjs").RegistroDaExecucao} registro
 * @param {OperacoesDeFs} [fs]
 * @returns {Promise<string>} caminho final gravado
 */
export async function gravarRegistro(pasta, registro, fs = {}) {
  if (typeof pasta !== "string" || pasta.trim() === "") {
    throw new ErroDeExecucao("pasta inválida: informe o caminho da pasta da execução");
  }
  if (typeof registro !== "object" || registro === null || Array.isArray(registro)) {
    throw new ErroDeExecucao("registro inválido: informe um objeto de registro da execução");
  }

  const operacoes = { ...FS_PADRAO, ...fs };
  const conteudo = `${JSON.stringify(registro, null, 2)}\n`;
  await operacoes.mkdir(pasta, { recursive: true });

  const destino = path.join(pasta, ARQUIVO_DO_REGISTRO);
  const temporario = path.join(pasta, `.${ARQUIVO_DO_REGISTRO}.${process.pid}-${randomBytes(4).toString("hex")}.tmp`);

  try {
    await escreverComFsync(temporario, conteudo, operacoes.open);
    await renomearComRetentativa(temporario, destino, operacoes.rename, operacoes.esperar);
  } catch (erro) {
    try {
      await operacoes.rm(temporario, { force: true });
    } catch {
      // Não esconde o erro original da gravação ou do rename.
    }
    throw erro;
  }

  return destino;
}

async function escreverComFsync(temporario, conteudo, abrir) {
  const arquivo = await abrir(temporario, "w");
  let erroDaEscrita = null;
  try {
    await arquivo.writeFile(conteudo, "utf8");
    await arquivo.sync();
  } catch (erro) {
    erroDaEscrita = erro;
    throw erro;
  } finally {
    try {
      await arquivo.close();
    } catch (erroAoFechar) {
      if (!erroDaEscrita) throw erroAoFechar;
    }
  }
}

async function renomearComRetentativa(temporario, destino, renomear, esperar) {
  for (let tentativa = 1; tentativa <= MAXIMO_DE_TENTATIVAS_DE_RENAME; tentativa++) {
    try {
      await renomear(temporario, destino);
      return;
    } catch (erro) {
      const transitorio = CODIGOS_TRANSITORIOS_DE_RENAME.has(erro?.code);
      if (!transitorio || tentativa === MAXIMO_DE_TENTATIVAS_DE_RENAME) throw erro;
      await esperar(ESPERA_DO_RENAME_MS * tentativa);
    }
  }
}
