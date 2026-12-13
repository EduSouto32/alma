// Do que o Claude Code manda ao gancho até o texto do aviso, ou null.
import { decidirAviso } from "./decidirAviso.mjs";
import { registrarUso } from "./registroDaSessao.mjs";
import { usoDaFerramenta } from "./usoDaFerramenta.mjs";

/**
 * @param {object} chamada o JSON do PostToolUse
 * @param {{ pasta: string, agora: number }} ambiente
 */
export function avisoDaChamada(chamada, { pasta, agora }) {
  // Agente existe para ler e escrever: só a sessão principal conta. `agent_type` sozinho é uma sessão aberta com --agent.
  if (chamada.agent_id || chamada.agent_type || !chamada.session_id || !chamada.tool_use_id) return null;
  const feito = usoDaFerramenta(chamada.tool_name, chamada.tool_input);
  if (!feito) return null;
  const usos = registrarUso({ pasta, sessao: chamada.session_id, uso: { id: chamada.tool_use_id, ...feito }, agora });
  return decidirAviso(usos, chamada.tool_use_id);
}
