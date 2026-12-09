// A sincronização inteira sobre um conjunto de locais: leva o padrão da alma a todo agente e a toda conta do Claude.
// Os locais entram por parâmetro (a máquina de verdade, ou uma pasta temporária nos testes).
import { copyFileSync, existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { comEu, fonteSuficiente } from "./conteudo.mjs";
import { lerOuNada, sincronizarCopias } from "./copias.mjs";
import { importacaoDe } from "./importacao.mjs";
import { sincronizarOpencode } from "./opencode.mjs";
import { sincronizarPerfis } from "./perfisDoClaude.mjs";
import { avisoDaVersaoDoOrbit } from "./versaoDoOrbit.mjs";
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
  const versaoDoOrbit = avisoDaVersaoDoOrbit(lerOuNada(locais.orbit.versao), lerOuNada(join(locais.orbit.pasta, ".git", "HEAD")));
  const avisos = [
    ...(eu ? [eu] : []),
    ...(versaoDoOrbit ? [versaoDoOrbit] : []),
    ...sincronizarCopias(locais.destinos, padrao, lerOuNada(locais.regrasDoOrbit)),
    ...sincronizarOpencode(locais.opencode, locais.alma, locais.casa),
    ...sincronizarPerfis({
      foraDoOrca: locais.claudeForaDoOrca,
      perfisDoOrca: locais.perfisDoOrca,
      agentesGlobais: locais.agentesDoClaude,
      script: locais.script,
      pastaDeGanchos: locais.pastaDeGanchos,
      importacao: importacaoDe(locais.fonte, locais.casa),
    }),
  ];
  return { recusa: null, avisos };
}

/** Quem acabou de clonar ganha um EU.md a partir do modelo. Um EU.md que já existe é da pessoa: nunca é tocado. */
function garantirEu({ eu, modeloDoEu }) {
  if (existsSync(eu) || !existsSync(modeloDoEu)) return null;
  copyFileSync(modeloDoEu, eu);
  return `criado ${eu} a partir do modelo: escreva nele quem você é e como trabalha`;
}
