// Resume o estado e a atividade de um subagente a partir do meta.json e da transcrição .jsonl. Função pura.
import { acaoDaFerramenta } from "./acaoDaFerramenta.mjs";

const LIMITE_INTERROMPIDO_MS = 15 * 60 * 1000;
const LIMITE_TEXTO = 4000;
const ULTIMAS_ACOES = 3;

/** @returns {number | null} */
function timestampEmMs(valor) {
  if (typeof valor === "number" && Number.isFinite(valor)) return valor;
  if (typeof valor !== "string" || !valor) return null;
  const ms = Date.parse(valor);
  return Number.isFinite(ms) ? ms : null;
}

/** @returns {string | null} */
function textoDaMensagemUser(conteudo) {
  if (typeof conteudo === "string") return conteudo;
  if (!Array.isArray(conteudo)) return null;

  const textos = conteudo
    .filter((bloco) => bloco && bloco.type === "text" && typeof bloco.text === "string")
    .map((bloco) => bloco.text);

  return textos.length > 0 ? textos.join("\n") : null;
}

function determinarEstado({ finalizado, ultimoTimestamp, textoFinal, agora }) {
  if (!finalizado) {
    if (
      typeof ultimoTimestamp === "number" &&
      typeof agora === "number" &&
      agora - ultimoTimestamp > LIMITE_INTERROMPIDO_MS
    ) {
      return "interrompido";
    }
    return "rodando";
  }

  if (/\bSTATUS:\s*BLOQUEADO\b/.test(textoFinal)) return "bloqueado";
  if (/\bSTATUS:\s*FALTA_CONTEXTO\b/.test(textoFinal)) return "falta-contexto";
  return "pronto";
}

/**
 * Monta o resumo estruturado de um subagente a partir dos metadados e das linhas do `.jsonl`.
 *
 * @param {{ meta: Record<string, any>, linhas?: string | null, agora: number }} entrada
 */
export function resumoDoAgente({ meta, linhas, agora }) {
  const dadosMeta = meta && typeof meta === "object" ? meta : {};
  const finalizado = Boolean(dadosMeta.finished);

  let inicio = null;
  let ultimoTimestamp = null;
  let ferramentas = 0;
  let tarefaEncontrada = null;
  let ultimoTextoAssistant = "";
  const acoes = [];

  if (typeof linhas === "string" && linhas.length > 0) {
    for (const linhaBruta of linhas.split(/\r?\n/)) {
      const linha = linhaBruta.trim();
      if (!linha) continue;

      let evento;
      try {
        evento = JSON.parse(linha);
      } catch {
        // Linha JSON truncada ou malformada é ignorada conforme o contrato.
        continue;
      }

      if (!evento || typeof evento !== "object") continue;

      const instante = timestampEmMs(evento.timestamp);
      if (instante !== null) {
        if (inicio === null) inicio = instante;
        ultimoTimestamp = instante;
      }

      if (evento.type === "user" && tarefaEncontrada === null) {
        const textoUser = textoDaMensagemUser(evento.message?.content);
        if (textoUser !== null) tarefaEncontrada = textoUser;
      } else if (evento.type === "assistant") {
        const conteudo = evento.message?.content;
        if (Array.isArray(conteudo)) {
          const textosDoTurno = [];
          for (const bloco of conteudo) {
            if (!bloco || typeof bloco !== "object") continue;
            if (bloco.type === "tool_use") {
              ferramentas += 1;
              const acao = acaoDaFerramenta(bloco);
              if (acao) acoes.push(acao);
            } else if (bloco.type === "text" && typeof bloco.text === "string" && bloco.text.trim()) {
              textosDoTurno.push(bloco.text);
            }
          }
          if (textosDoTurno.length > 0) {
            ultimoTextoAssistant = textosDoTurno.join("\n");
          }
        } else if (typeof conteudo === "string" && conteudo.trim()) {
          ultimoTextoAssistant = conteudo;
        }
      }
    }
  }

  const tipo = dadosMeta.agentType ?? null;
  const fim = finalizado ? ultimoTimestamp : null;
  const tarefa = (tarefaEncontrada ?? "").slice(0, LIMITE_TEXTO);
  const retorno = ultimoTextoAssistant.slice(0, LIMITE_TEXTO);
  const estado = determinarEstado({
    finalizado,
    ultimoTimestamp,
    textoFinal: ultimoTextoAssistant,
    agora,
  });

  return {
    id: dadosMeta.toolUseId ?? null,
    tipo,
    ia: tipo === "gemini" ? "gemini" : "claude",
    descricao: dadosMeta.description ?? "",
    modelo: dadosMeta.model ?? null,
    profundidade: dadosMeta.spawnDepth ?? 1,
    inicio,
    fim,
    estado,
    ferramentas,
    tarefa,
    retorno,
    acoes: acoes.slice(-ULTIMAS_ACOES),
  };
}
