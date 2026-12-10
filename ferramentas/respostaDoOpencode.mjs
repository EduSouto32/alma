// A resposta de um `opencode run --format json`: uma linha JSON por evento. Interessa a sessão, o texto da última
// mensagem do agente e os erros; o resto (leituras, passos) é o que não pode encher o contexto de quem chamou.
// Função pura.

/** @returns {{ sessao: string | null, texto: string, erros: string[], ferramentas: number }} */
export function respostaDoOpencode(jsonl) {
  let sessao = null;
  let ultimaMensagem = null;
  let textos = [];
  const erros = [];
  let ferramentas = 0;
  for (const linha of jsonl.split("\n")) {
    const evento = lerLinha(linha);
    if (!evento) continue;
    sessao ??= evento.sessionID ?? null;
    if (evento.type === "tool_use") ferramentas++;
    if (evento.type === "error") erros.push(evento.error?.data?.message ?? evento.error?.name ?? "erro sem descrição");
    if (evento.type === "text" && evento.part?.text) {
      if (evento.part.messageID !== ultimaMensagem) {
        ultimaMensagem = evento.part.messageID;
        textos = [];
      }
      textos.push(evento.part.text);
    }
  }
  return { sessao, texto: textos.join("\n").trim(), erros, ferramentas };
}

function lerLinha(linha) {
  if (!linha.trim().startsWith("{")) return null;
  try {
    return JSON.parse(linha);
  } catch {
    // Linha de log misturada com os eventos: não é evento, fica de fora.
    return null;
  }
}

const PASSAGEIRA = /service unavailable|max_wait_ms|rate limit|too many requests|\b(429|502|503)\b|overloaded/i;

/**
 * A NVIDIA recusou por fila cheia ou limite de uso antes de o agente fazer qualquer coisa? Aí dá para tentar de novo sem
 * repetir trabalho. Depois de uma ferramenta usada, não: o agente pode ter escrito arquivos.
 */
export const falhaPassageira = ({ erros, ferramentas }) => ferramentas === 0 && erros.some((erro) => PASSAGEIRA.test(erro));
