// A sincronização inteira sobre um conjunto de locais: leva o padrão da soulAgents a todo agente e a toda conta do Claude.
// Os locais entram por parâmetro (a máquina de verdade, ou uma pasta temporária nos testes).
import { copyFileSync, existsSync, readFileSync } from "node:fs";
import { withOwner, sufficientSource } from "./content.mjs";
import { readOrNothing, syncCopies } from "./copies.mjs";
import { importLineOf } from "./importLine.mjs";
import { syncMemory } from "./sharedMemory.mjs";
import { claudeFolders, syncProfiles } from "./claudeProfiles.mjs";
import { syncSkills } from "./skills.mjs";
import { isWorktree } from "./worktree.mjs";

/**
 * @returns {{ recusa: string | null, avisos: string[] }} por que não sincronizou, ou o que mudou (uma frase por item)
 */
export function sincronizar(locais) {
  if (isWorktree(locais.soulAgents)) {
    return { recusa: `${locais.soulAgents} é um worktree; sincronize pela pasta principal da soulAgents.`, avisos: [] };
  }
  const fonte = readFileSync(locais.fonte, "utf8");
  if (!sufficientSource(fonte)) {
    return { recusa: `${locais.fonte} está vazio ou curto demais; nada foi sincronizado. Confira o arquivo.`, avisos: [] };
  }

  const eu = garantirEu(locais);
  const padrao = withOwner(fonte, readOrNothing(locais.eu));
  const avisos = [
    ...(eu ? [eu] : []),
    ...syncCopies(locais.destinos, padrao),
    ...syncSkills(locais.skills),
    ...syncProfiles({
      foraDoOrca: locais.claudeForaDoOrca,
      perfisDoOrca: locais.perfisDoOrca,
      agentesGlobais: locais.agentesDoClaude,
      script: locais.script,
      pastaDeGanchos: locais.pastaDeGanchos,
      importacao: importLineOf(locais.fonte, locais.casa),
    }),
    ...syncMemory({ claudeFolders: claudeFolders(locais.claudeForaDoOrca, locais.perfisDoOrca), sharedMemory: locais.sharedMemory }),
  ];
  return { recusa: null, avisos };
}

/** Quem acabou de clonar ganha um EU.md a partir do modelo. Um EU.md que já existe é da pessoa: nunca é tocado. */
function garantirEu({ eu, modeloDoEu }) {
  if (existsSync(eu) || !existsSync(modeloDoEu)) return null;
  copyFileSync(modeloDoEu, eu);
  return `criado ${eu} a partir do modelo: escreva nele quem você é e como trabalha`;
}
