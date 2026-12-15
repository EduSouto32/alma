// Cada skill da soulAgents (uma pasta em <soulAgents>/skills) fica ligada na pasta de skills de cada agente instalado que lê skills.
import { existsSync, lstatSync, mkdirSync, readdirSync, readlinkSync, unlinkSync } from "node:fs";
import { dirname, join, resolve, sep } from "node:path";
import { linkFolder } from "./linkFolder.mjs";

/**
 * Liga as skills da soulAgents e desliga as que saíram dela. Uma pasta de verdade com o mesmo nome é da pessoa: fica, e vira
 * aviso. Uma falha numa pasta de agente vira aviso e não impede as outras.
 * @param {{ daAlma: string, pastas: string[] }} skills a pasta das skills na soulAgents e a pasta de skills de cada agente; o
 *   agente está instalado quando a pasta dele (a de cima) existe, e a de skills é criada se faltar
 * @returns {string[]} o que mudou ou precisa de atenção, uma frase por item
 */
export function syncSkills({ daAlma, pastas }) {
  const nomes = existsSync(daAlma)
    ? readdirSync(daAlma, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name)
    : [];
  const avisos = [];
  for (const pasta of pastas.filter((p) => existsSync(dirname(p)))) {
    try {
      if (nomes.length > 0) mkdirSync(pasta, { recursive: true });
      if (!existsSync(pasta)) continue;
      for (const nome of nomes) {
        const link = join(pasta, nome);
        const feito = linkFolder(link, join(daAlma, nome));
        if (feito) avisos.push(`Skills: ${feito}`);
        else if (!lstatSync(link).isSymbolicLink()) avisos.push(`Skills: ${link} é uma pasta sua; a skill ${nome} da soulAgents não foi ligada ali`);
      }
      for (const orfa of ligacoesOrfas(pasta, daAlma, nomes)) {
        unlinkSync(orfa);
        avisos.push(`Skills: ${orfa} saiu da soulAgents e foi desligada`);
      }
    } catch (erro) {
      avisos.push(`Skills: falhou em ${pasta}: ${erro.message}`);
    }
  }
  return avisos;
}

/** Os links da pasta que apontam para dentro das skills da soulAgents, para uma skill que não existe mais. */
function ligacoesOrfas(pasta, daAlma, nomes) {
  const dentroDaAlma = `${resolve(daAlma).toLowerCase()}${sep}`;
  return readdirSync(pasta, { withFileTypes: true })
    .filter((d) => d.isSymbolicLink() && !nomes.includes(d.name))
    .map((d) => join(pasta, d.name))
    .filter((link) => `${resolve(readlinkSync(link)).toLowerCase()}${sep}`.startsWith(dentroDaAlma));
}
