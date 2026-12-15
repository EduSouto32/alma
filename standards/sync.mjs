// Mantém o padrão da soulAgents (o CLAUDE.md deste repositório) em todo agente de IA e em toda conta do Claude.
// Roda sozinho ao começar uma sessão do Claude; também pode ser rodado à mão: node <soulAgents>/standards/sync.mjs
// Em silêncio quando está tudo certo; quando muda algo, diz o quê numa linha por item.
import { machineLocations } from "./targets.mjs";
import { sincronizar } from "./synchronization.mjs";

const locais = machineLocations();
try {
  const { recusa, avisos } = sincronizar(locais);
  if (recusa) console.log(`Padrões: ${recusa}`);
  else if (avisos.length > 0) console.log(`Padrões sincronizados:\n- ${avisos.join("\n- ")}`);
} catch (erro) {
  // Nunca derruba a sessão: avisa e segue.
  console.log(`Padrões: a sincronização falhou (${erro.message}). Rode node ${locais.script} para ver.`);
}
