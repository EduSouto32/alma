// Leva o CLAUDE.md para o arquivo de instruções de cada agente instalado.
import { copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { MARCA, montarCopia, podeSobrescrever } from "./conteudo.mjs";
import { nomeDoBackup } from "./nomeDoBackup.mjs";

export const lerOuNada = (caminho) => (existsSync(caminho) ? readFileSync(caminho, "utf8") : null);

/**
 * Uma falha num agente (arquivo só de leitura, antivírus) vira aviso e não impede os outros.
 * @returns {string[]} o que mudou ou precisa de atenção, uma frase por item
 */
export function sincronizarCopias(destinos, fonte, regrasDoOrbit = null, agora = new Date()) {
  const avisos = [];
  for (const destino of destinos) {
    try {
      const feito = sincronizarCopia(destino, fonte, regrasDoOrbit, agora);
      if (feito) avisos.push(feito);
    } catch (erro) {
      avisos.push(`${destino.agente}: falhou em ${join(destino.pasta, destino.arquivo)}: ${erro.message}`);
    }
  }
  return avisos;
}

function sincronizarCopia({ agente, pasta, arquivo }, fonte, regrasDoOrbit, agora) {
  if (!existsSync(pasta)) return null;

  const caminho = join(pasta, arquivo);
  const atual = lerOuNada(caminho);
  const desejado = montarCopia(fonte, agente, regrasDoOrbit);
  if (atual === desejado) return null;

  if (!podeSobrescrever(atual, fonte)) {
    return `${agente}: ${caminho} foi escrito à mão; não sobrescrevi. Junte ao CLAUDE.md o que for dele e apague o arquivo.`;
  }

  // Sem a marca, o arquivo não foi gerado aqui: pode ter um trecho acrescentado à mão. Fica um backup.
  const backup = atual !== null && !atual.includes(MARCA) ? nomeDoBackup(caminho, agora, existsSync) : null;
  if (backup) copyFileSync(caminho, backup);

  writeFileSync(caminho, desejado, "utf8");
  if (atual === null) return `${agente}: criado ${caminho}`;
  return `${agente}: atualizado ${caminho}${backup ? `; o que estava lá foi para ${backup}` : ""}`;
}
