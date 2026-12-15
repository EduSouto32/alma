// Prepara uma máquina para seguir a soulAgents. Roda uma vez por máquina (e de novo quando quiser; não estraga nada):
//
//   node instalar.mjs
//
// O que já existia no lugar não é apagado: vai para <nome>.antes-da-alma-<data>-<hora>. Depois disso, a
// sincronização roda sozinha a cada sessão do Claude.
import { machineLocations } from "./standards/targets.mjs";
import { instalar } from "./standards/installation.mjs";

try {
  const argumentos = process.argv.slice(2);
  if (argumentos.length > 0) throw new Error(`não recebo argumentos (veio ${argumentos.join(" ")}); rode só node instalar.mjs`);
  const locais = machineLocations();
  const { feito, sincronizacao } = instalar(locais);
  console.log(feito.length > 0 ? `\nAlma instalada a partir de ${locais.soulAgents}:\n- ${feito.join("\n- ")}` : `\nA soulAgents já estava instalada a partir de ${locais.soulAgents}.`);
  if (sincronizacao.recusa) console.log(`\nPadrões: ${sincronizacao.recusa}`);
  else if (sincronizacao.avisos.length > 0) console.log(`\nPadrões sincronizados:\n- ${sincronizacao.avisos.join("\n- ")}`);
} catch (erro) {
  console.error(`\nA instalação parou: ${erro.message}`);
  process.exitCode = 1;
}
