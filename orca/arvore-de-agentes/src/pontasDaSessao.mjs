// Lê o começo e o fim do .jsonl de uma sessão, sem carregar o arquivo inteiro (ele passa de megabytes).
import { closeSync, fstatSync, openSync, readSync } from "node:fs";

const TAMANHO_DA_PONTA = 64 * 1024;

function lerTrecho(fd, posicao, tamanho) {
  const buffer = Buffer.allocUnsafe(tamanho);
  const lidos = readSync(fd, buffer, 0, tamanho, posicao);
  return buffer.toString("utf8", 0, lidos);
}

/** @returns {{ inicio: string, fim: string }} */
export function lerPontasDaSessao(caminho) {
  const fd = openSync(caminho, "r");
  try {
    const tamanho = fstatSync(fd).size;
    const inicio = lerTrecho(fd, 0, Math.min(TAMANHO_DA_PONTA, tamanho));
    const posicaoDoFim = Math.max(0, tamanho - TAMANHO_DA_PONTA);
    const fim = posicaoDoFim === 0 ? inicio : lerTrecho(fd, posicaoDoFim, tamanho - posicaoDoFim);
    return { inicio, fim };
  } finally {
    closeSync(fd);
  }
}
