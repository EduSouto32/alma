// Compara pastas normalizadas (sem caixa no Windows). Funções puras.
import path from "node:path";

function paraComparar(caminho) {
  const absoluto = path.resolve(caminho);
  return process.platform === "win32" ? absoluto.toLowerCase() : absoluto;
}

export function mesmaPasta(a, b) {
  return paraComparar(a) === paraComparar(b);
}

export function estaDentro(pai, filho) {
  const relativo = path.relative(paraComparar(pai), paraComparar(filho));
  if (relativo === "") return true;
  return relativo !== ".." && !relativo.startsWith(`..${path.sep}`) && !path.isAbsolute(relativo);
}
