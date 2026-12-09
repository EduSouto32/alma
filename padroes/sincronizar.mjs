// Mantém o padrão da alma (o CLAUDE.md deste repositório) em todo agente de IA e em toda conta do Claude.
// Roda sozinho ao começar uma sessão do Claude; também pode ser rodado à mão: node <alma>/padroes/sincronizar.mjs
// Em silêncio quando está tudo certo; quando muda algo, diz o quê numa linha por item.
import { readFileSync } from "node:fs";
import { fonteSuficiente } from "./conteudo.mjs";
import { lerOuNada, sincronizarCopias } from "./copias.mjs";
import {
  AGENTES_DO_CLAUDE,
  ALMA,
  CASA,
  CLAUDE_FORA_DO_ORCA,
  DESTINOS,
  ESTE_SCRIPT,
  FONTE,
  OPENCODE,
  PASTA_DE_GANCHOS,
  PERFIS_DO_ORCA,
  REGRAS_DO_ORBIT,
} from "./destinos.mjs";
import { importacaoDe } from "./importacao.mjs";
import { sincronizarOpencode } from "./opencode.mjs";
import { sincronizarPerfis } from "./perfisDoClaude.mjs";
import { ehWorktree } from "./worktree.mjs";

/** Por que não sincronizar agora, ou null quando pode. */
function motivoParaNaoSincronizar(fonte) {
  if (ehWorktree(ALMA)) return `${ALMA} é um worktree; sincronize pela pasta principal da alma.`;
  if (!fonteSuficiente(fonte)) return `${FONTE} está vazio ou curto demais; nada foi sincronizado. Confira o arquivo.`;
  return null;
}

try {
  const fonte = readFileSync(FONTE, "utf8");
  const motivo = motivoParaNaoSincronizar(fonte);
  if (motivo) {
    console.log(`Padrões: ${motivo}`);
  } else {
    const avisos = [
      ...sincronizarCopias(DESTINOS, fonte, lerOuNada(REGRAS_DO_ORBIT)),
      ...sincronizarOpencode(OPENCODE, ALMA, CASA),
      ...sincronizarPerfis({
        foraDoOrca: CLAUDE_FORA_DO_ORCA,
        perfisDoOrca: PERFIS_DO_ORCA,
        agentesGlobais: AGENTES_DO_CLAUDE,
        script: ESTE_SCRIPT,
        pastaDeGanchos: PASTA_DE_GANCHOS,
        importacao: importacaoDe(FONTE, CASA),
      }),
    ];
    if (avisos.length > 0) {
      console.log(`Padrões sincronizados:\n- ${avisos.join("\n- ")}`);
    }
  }
} catch (erro) {
  // Nunca derruba a sessão: avisa e segue.
  console.log(`Padrões: a sincronização falhou (${erro.message}). Rode node ${ESTE_SCRIPT} para ver.`);
}
