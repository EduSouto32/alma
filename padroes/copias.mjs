// Leva o CLAUDE.md para o arquivo de instruções de cada agente instalado.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { montarCopia, podeSobrescrever } from "./conteudo.mjs";

export const lerOuNada = (caminho) => (existsSync(caminho) ? readFileSync(caminho, "utf8") : null);

/** @returns {string[]} o que mudou ou precisa de atenção, uma frase por item */
export function sincronizarCopias(destinos, fonte, regrasDoOrbit = null) {
  const avisos = [];
  for (const { agente, pasta, arquivo } of destinos) {
    if (!existsSync(pasta)) continue;

    const caminho = join(pasta, arquivo);
    const atual = lerOuNada(caminho);
    const desejado = montarCopia(fonte, agente, regrasDoOrbit);
    if (atual === desejado) continue;

    if (!podeSobrescrever(atual, fonte)) {
      avisos.push(`${agente}: ${caminho} foi escrito à mão; não sobrescrevi. Junte ao CLAUDE.md o que for dele e apague o arquivo.`);
      continue;
    }

    writeFileSync(caminho, desejado, "utf8");
    avisos.push(`${agente}: ${atual === null ? "criado" : "atualizado"} ${caminho}`);
  }
  return avisos;
}
