// Liga uma pasta à pasta da soulAgents. No Windows é junção (não pede administrador); no Linux e no Mac, link simbólico.
import { lstatSync, readlinkSync, renameSync, symlinkSync, unlinkSync } from "node:fs";
import { resolve } from "node:path";

const mesmoCaminho = (a, b) => resolve(a).toLowerCase() === resolve(b).toLowerCase();

/**
 * Garante que `link` aponte para `alvo`. Um link que aponta para outro lugar é refeito; uma pasta de verdade no
 * caminho só é tirada do lugar quando `guardarPastaEm` diz para onde (nunca se apaga o que a pessoa tinha).
 * @returns {string | null} o que foi feito, ou null quando já estava certo
 */
export function linkFolder(link, alvo, guardarPastaEm = null) {
  const info = lstatExiste(link) ? lstatSync(link) : null;
  if (info?.isSymbolicLink()) {
    if (mesmoCaminho(readlinkSync(link), alvo)) return null;
    unlinkSync(link);
  } else if (info) {
    if (guardarPastaEm === null) return null;
    renameSync(link, guardarPastaEm);
  }
  symlinkSync(alvo, link, "junction");
  return `${link} ligada a ${alvo}`;
}

function lstatExiste(caminho) {
  try {
    lstatSync(caminho);
    return true;
  } catch (erro) {
    if (erro.code === "ENOENT") return false;
    throw erro;
  }
}
