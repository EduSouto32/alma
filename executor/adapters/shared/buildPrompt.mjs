// Builds the prompt for a part: each CLI's warning, task, done criteria, starting paths and, when implementing, the files it may touch. Pure function.
import { fixBlock, list } from "./promptBlocks.mjs";

/**
 * @param {{ task: string, done?: string, startPaths?: string[], files?: string[], fix?: { file: string, line: number | null, defect: string, fix: string }[] }} part
 * `fix`, when present, are the review findings: the work is already in the folder and only they are fixed.
 * @param {"read" | "implement"} mode
 * @param {string} notice the execution rules, specific to the CLI
 */
export function buildPrompt(part, mode, notice) {
  const blocks = [
    notice,
    `Task:\n${part.task}`,
    part.done ? `Done when:\n${part.done}` : null,
    fixBlock("Fix: the work for this part is already in the folder and the review found the defects listed below. Fix only those; do not redo or change anything else. The defects are", part.fix),
    list("Starting paths:", part.startPaths),
    mode === "implement" ? list("Files this part may touch (do not touch others):", part.files) : null,
  ];
  return blocks.filter(Boolean).join("\n\n");
}
