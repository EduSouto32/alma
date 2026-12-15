// Builds the prompt for a part: each CLI's warning, task, done criteria, starting paths and, when implementing, the files it may touch. Pure function.
import { fixBlock, lista } from "./promptBlocks.mjs";

/**
 * @param {{ tarefa: string, pronto?: string, partida?: string[], arquivos?: string[], correcao?: { arquivo: string, linha: number | null, defeito: string, correcao: string }[] }} part
 * `correcao`, when present, are the review findings: the work is already in the folder and only they are fixed.
 * @param {"leitura" | "implementacao"} mode
 * @param {string} notice the execution rules, specific to the CLI
 */
export function buildPrompt(part, mode, notice) {
  const blocks = [
    notice,
    `Task:\n${part.tarefa}`,
    part.pronto ? `Done when:\n${part.pronto}` : null,
    fixBlock("Fix: the work for this part is already in the folder and the review found the defects listed below. Fix only those; do not redo or change anything else. The defects are", part.correcao),
    lista("Starting paths:", part.partida),
    mode === "implementacao" ? lista("Files this part may touch (do not touch others):", part.arquivos) : null,
  ];
  return blocks.filter(Boolean).join("\n\n");
}
