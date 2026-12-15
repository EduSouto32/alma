// Uma sessão por vez mexe na memória comum: quem pega a trava faz o trabalho, as outras pulam em silêncio.
import { mkdirSync, rmSync, statSync } from "node:fs";

const VALIDADE_MS = 2 * 60 * 1000;

/**
 * Tenta pegar a trava (`mkdir` é atômico). Uma trava mais velha que a validade é de uma sessão que caiu: é retomada.
 * @param {string} caminho  @param {Date} agora  @param {number} validadeMs
 * @returns {{ liberar: () => void } | null} null quando outra sessão está com a trava
 */
export function travar(caminho, agora, validadeMs = VALIDADE_MS) {
  for (let tentativa = 0; tentativa < 2; tentativa++) {
    try {
      mkdirSync(caminho);
      return { liberar: () => rmSync(caminho, { recursive: true, force: true }) };
    } catch (erro) {
      if (erro.code !== "EEXIST") throw erro;
    }
    try {
      if (agora.getTime() - statSync(caminho).mtimeMs <= validadeMs) return null;
    } catch (erro) {
      if (erro.code !== "ENOENT") throw erro; // foi liberada agora mesmo: tenta pegar de novo
      continue;
    }
    rmSync(caminho, { recursive: true, force: true });
  }
  return null;
}
