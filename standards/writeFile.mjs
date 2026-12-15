// Toda gravação de arquivo da soulAgents passa por aqui: nunca deixa um arquivo pela metade.
import { renameSync, rmSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";

/**
 * Grava num arquivo temporário ao lado e só então troca o definitivo. Se o processo cair no meio, o arquivo antigo
 * fica inteiro (um settings.json pela metade quebra a conta do Claude). Na falha, o temporário é apagado e o erro sobe.
 */
export function writeFile(caminho, texto) {
  const temporario = `${caminho}.soul-agents-${process.pid}-${randomBytes(4).toString("hex")}.tmp`;
  try {
    writeFileSync(temporario, texto, "utf8");
    renameSync(temporario, caminho);
  } catch (erro) {
    rmSync(temporario, { force: true });
    throw erro;
  }
}
