// A sincronização inteira sobre um conjunto de locais: leva o padrão da alma a todo agente e a toda conta do Claude.
// Os locais entram por parâmetro (a máquina de verdade, ou uma pasta temporária nos testes).
import { copyFileSync, existsSync, readFileSync } from "node:fs";
import { comEu, fonteSuficiente } from "./conteudo.mjs";
import { lerOuNada, sincronizarCopias } from "./copias.mjs";
import { importacaoDe } from "./importacao.mjs";
import { sincronizarMemoria } from "./memoriaComum.mjs";
import { pastasDoClaude, sincronizarPerfis } from "./perfisDoClaude.mjs";
import { sincronizarSkills } from "./skills.mjs";
import { ehWorktree } from "./worktree.mjs";

/**
 * @returns {{ recusa: string | null, avisos: string[] }} por que não sincronizou, ou o que mudou (uma frase por item)
 */
export function sincronizar(locais) {
  if (ehWorktree(locais.alma)) {
    return { recusa: `${locais.alma} é um worktree; sincronize pela pasta principal da alma.`, avisos: [] };
  }
  const fonte = readFileSync(locais.fonte, "utf8");
  if (!fonteSuficiente(fonte)) {
    return { recusa: `${locais.fonte} está vazio ou curto demais; nada foi sincronizado. Confira o arquivo.`, avisos: [] };
  }

  const eu = garantirEu(locais);
  const padrao = comEu(fonte, lerOuNada(locais.eu));
  const avisos = [
    ...(eu ? [eu] : []),
    ...sincronizarCopias(locais.destinos, padrao),
    ...sincronizarSkills(locais.skills),
    ...sincronizarPerfis({
      foraDoOrca: locais.claudeForaDoOrca,
      perfisDoOrca: locais.perfisDoOrca,
      agentesGlobais: locais.agentesDoClaude,
      script: locais.script,
      scriptDoAviso: locais.scriptDoAviso,
      pastaDeGanchos: locais.pastaDeGanchos,
      importacao: importacaoDe(locais.fonte, locais.casa),
    }),
    ...sincronizarMemoria({ pastasDoClaude: pastasDoClaude(locais.claudeForaDoOrca, locais.perfisDoOrca), memoriaComum: locais.memoriaComum }),
  ];
  return { recusa: null, avisos };
}

/** Quem acabou de clonar ganha um EU.md a partir do modelo. Um EU.md que já existe é da pessoa: nunca é tocado. */
function garantirEu({ eu, modeloDoEu }) {
  if (existsSync(eu) || !existsSync(modeloDoEu)) return null;
  copyFileSync(modeloDoEu, eu);
  return `criado ${eu} a partir do modelo: escreva nele quem você é e como trabalha`;
}
