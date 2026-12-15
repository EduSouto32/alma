// Summarizes a subagent's state and activity from meta.json and its .jsonl transcript. Pure function.
import { toolAction } from "./toolAction.mjs";

const LIMIT_INTERRUPTED_MS = 15 * 60 * 1000;
const LIMIT_TEXT = 4000;
const LAST_ACTIONS = 3;

/** @returns {number | null} */
function timestampInMs(value) {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value !== "string" || !value) return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}

/** @returns {string | null} */
function textOfUserMessage(content) {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return null;

  const texts = content
    .filter((block) => block && block.type === "text" && typeof block.text === "string")
    .map((block) => block.text);

  return texts.length > 0 ? texts.join("\n") : null;
}

function determineState({ finalizado, ultimoTimestamp, textoFinal, agora }) {
  if (!finalizado) {
    if (
      typeof ultimoTimestamp === "number" &&
      typeof agora === "number" &&
      agora - ultimoTimestamp > LIMIT_INTERRUPTED_MS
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
 * Builds the structured summary of a subagent from its metadata and the lines of the `.jsonl` file.
 *
 * @param {{ meta: Record<string, any>, linhas?: string | null, agora: number }} entrada
 */
export function agentSummary({ meta, linhas, agora }) {
  const metaData = meta && typeof meta === "object" ? meta : {};
  const finalizado = Boolean(metaData.finished);

  let inicio = null;
  let ultimoTimestamp = null;
  let ferramentas = 0;
  let foundTask = null;
  let lastAssistantText = "";
  const actions = [];

  if (typeof linhas === "string" && linhas.length > 0) {
    for (const rawLine of linhas.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line) continue;

      let event;
      try {
        event = JSON.parse(line);
      } catch {
        // A truncated or malformed JSON line is ignored, per the contract.
        continue;
      }

      if (!event || typeof event !== "object") continue;

      const instant = timestampInMs(event.timestamp);
      if (instant !== null) {
        if (inicio === null) inicio = instant;
        ultimoTimestamp = instant;
      }

      if (event.type === "user" && foundTask === null) {
        const userText = textOfUserMessage(event.message?.content);
        if (userText !== null) foundTask = userText;
      } else if (event.type === "assistant") {
        const content = event.message?.content;
        if (Array.isArray(content)) {
          const turnTexts = [];
          for (const block of content) {
            if (!block || typeof block !== "object") continue;
            if (block.type === "tool_use") {
              ferramentas += 1;
              const action = toolAction(block);
              if (action) actions.push(action);
            } else if (block.type === "text" && typeof block.text === "string" && block.text.trim()) {
              turnTexts.push(block.text);
            }
          }
          if (turnTexts.length > 0) {
            lastAssistantText = turnTexts.join("\n");
          }
        } else if (typeof content === "string" && content.trim()) {
          lastAssistantText = content;
        }
      }
    }
  }

  const tipo = metaData.agentType ?? null;
  const fim = finalizado ? ultimoTimestamp : null;
  const tarefa = (foundTask ?? "").slice(0, LIMIT_TEXT);
  const retorno = lastAssistantText.slice(0, LIMIT_TEXT);
  const estado = determineState({
    finalizado,
    ultimoTimestamp,
    textoFinal: lastAssistantText,
    agora,
  });

  return {
    id: metaData.toolUseId ?? null,
    tipo,
    ia: tipo === "gemini" ? "gemini" : "claude",
    descricao: metaData.description ?? "",
    modelo: metaData.model ?? null,
    profundidade: metaData.spawnDepth ?? 1,
    inicio,
    fim,
    estado,
    ferramentas,
    tarefa,
    retorno,
    acoes: actions.slice(-LAST_ACTIONS),
  };
}
