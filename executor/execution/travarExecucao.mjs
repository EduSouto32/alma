// Garante um processo por execução: <pastaDaExecucao>/execucao.trava, criada com "wx" e dona de um token.
// O pid só vale na mesma máquina: uma pasta dividida por rede, WSL ou contêiner não fica protegida.
import { randomUUID } from "node:crypto";
import { link, readFile, rename, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { ErroDeExecucao } from "./erroDeExecucao.mjs";

export const ARQUIVO_DA_TRAVA = "execucao.trava";

/** @param {number} pid */
export function processoEstaVivo(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (erro) {
    return erro.code === "EPERM";
  }
}

/** @returns {{ pid: number, token: string } | null} null quando vazio, ilegível ou fora do formato */
function lerDono(texto) {
  try {
    const dono = JSON.parse(texto);
    return Number.isInteger(dono?.pid) && dono.pid > 0 && typeof dono?.token === "string" && dono.token ? dono : null;
  } catch {
    return null;
  }
}

async function lerTextoOuNulo(caminho) {
  try {
    return await readFile(caminho, "utf8");
  } catch (erro) {
    if (erro.code === "ENOENT") return null;
    throw erro;
  }
}

async function apagarSeExiste(caminho) {
  try {
    await unlink(caminho);
  } catch (erro) {
    if (erro.code !== "ENOENT") throw erro;
  }
}

/**
 * @param {string} pastaDaExecucao
 * @param {{ processoVivo?: (pid: number) => boolean, agora?: () => Date, pid?: number }} [opcoes]
 * @returns {Promise<{ liberar: () => Promise<void> }>}
 * @throws {ErroDeExecucao} quando outro processo vivo tem a trava, ou ela está ilegível ou foi disputada
 */
export async function travarExecucao(pastaDaExecucao, { processoVivo = processoEstaVivo, agora = () => new Date(), pid = process.pid } = {}) {
  const caminho = path.join(pastaDaExecucao, ARQUIVO_DA_TRAVA);
  const token = randomUUID();
  const conteudo = JSON.stringify({ pid, instante: agora().toISOString(), token });

  async function criar() {
    try {
      await writeFile(caminho, conteudo, { flag: "wx" });
    } catch (erro) {
      if (erro.code === "EEXIST") return false;
      // No Windows, a trava que outro acabou de apagar ainda dá EPERM enquanto alguém a lê.
      if (erro.code === "EPERM") throw new ErroDeExecucao(`Não deu para criar a trava em ${caminho} (${erro.message}). Tente de novo.`, { cause: erro });
      throw erro;
    }
    return true;
  }

  /** Lê a trava e devolve o texto lido se o dono está morto; recusa se ela está viva ou ilegível; null se sumiu. */
  async function lerTravaMorta() {
    const lido = await lerTextoOuNulo(caminho);
    if (lido === null) return null;
    const dono = lerDono(lido);
    if (!dono) {
      throw new ErroDeExecucao(`Trava ilegível ou vazia em ${caminho} (pode ser outro processo gravando agora). Se nenhuma execução está rodando, apague o arquivo.`);
    }
    if (processoVivo(dono.pid)) {
      throw new ErroDeExecucao(`A execução já está em andamento no processo ${dono.pid} (trava em ${caminho}). Se esse processo não é do executor, apague o arquivo.`);
    }
    return lido;
  }

  // A tomada é serializada por um arquivo-guarda: sem ele, um perdedor que renomeia a trava nova de outro
  // abre uma janela em que um terceiro cria a sua, e os dois ficam donos.
  async function tomarSeMorta() {
    if ((await lerTravaMorta()) === null) return false; // sumiu: o wx seguinte decide
    const guarda = `${caminho}.tomada`;
    try {
      await writeFile(guarda, String(pid), { flag: "wx" });
    } catch (erro) {
      if (erro.code === "EEXIST") throw new ErroDeExecucao(`Outro processo está tomando a trava em ${caminho} agora (guarda em ${guarda}; se nenhum processo está tomando, apague-a).`);
      throw erro;
    }
    try {
      const lido = await lerTravaMorta();
      if (lido === null) return false;
      const apartada = `${caminho}.${token}.morta`;
      try {
        await rename(caminho, apartada);
      } catch (erro) {
        if (erro.code === "ENOENT") throw new ErroDeExecucao(`Outro processo tomou a trava em ${caminho} ao mesmo tempo.`);
        throw erro;
      }
      if ((await lerTextoOuNulo(apartada)) !== lido) {
        await devolverSemSobrescrever(apartada, caminho);
        throw new ErroDeExecucao(`Outro processo tomou a trava em ${caminho} ao mesmo tempo.`);
      }
      await unlink(apartada);
      if (!(await criar())) throw new ErroDeExecucao(`Outro processo tomou a trava em ${caminho} ao mesmo tempo.`);
      return true;
    } finally {
      await apagarSeExiste(guarda);
    }
  }

  if (!(await criar())) {
    // Dentro da tomada o arquivo some e reaparece; quem tomou a guarda é quem cria a nova.
    const criouNaTomada = await tomarSeMorta();
    if (!criouNaTomada && !(await criar())) throw new ErroDeExecucao(`Outro processo tomou a trava em ${caminho} ao mesmo tempo.`);
  }

  return {
    async liberar() {
      const atual = lerDono((await lerTextoOuNulo(caminho)) ?? "");
      if (atual?.token === token) await apagarSeExiste(caminho);
    },
  };
}

/** Põe o arquivo de volta no lugar só se o lugar estiver livre (link falha com EEXIST), e some com a cópia apartada. */
async function devolverSemSobrescrever(apartada, caminho) {
  try {
    await link(apartada, caminho);
  } catch (erro) {
    if (erro.code !== "EEXIST") throw erro;
  }
  await unlink(apartada);
}
