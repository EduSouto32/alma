// A assinatura de um arquivo que a soulAgents gerou: o hash do conteúdo, gravado na primeira linha. Se o conteúdo não bate
// com ela, alguém editou o arquivo à mão depois de gerado. Funções puras.
import { createHash } from "node:crypto";

/** O hash do conteúdo, igual com LF ou CRLF (um editor que troca as quebras de linha não conta como edição). */
export const signatureOf = (corpo) => `sha256:${createHash("sha256").update(corpo.replace(/\r\n/g, "\n")).digest("hex").slice(0, 16)}`;

/**
 * O arquivo gerado, com a assinatura na primeira linha, foi editado depois? Sem assinatura (gerado por uma versão
 * antiga da soulAgents) não dá para saber: conta como não editado.
 */
export function handEdited(texto) {
  const quebra = texto.indexOf("\n");
  const primeira = quebra === -1 ? texto : texto.slice(0, quebra);
  const assinada = primeira.match(/sha256:[0-9a-f]{16}/);
  if (!assinada) return false;
  return signatureOf(quebra === -1 ? "" : texto.slice(quebra + 1)) !== assinada[0];
}
