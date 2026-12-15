// Builds the review prompt: mode, criterion for what blocks, part, earlier findings and the diff, both delimited and stated as data. Pure function.
import { findingsBlock, delimitAsData, lista } from "../shared/promptBlocks.mjs";
import { REVIEW_MODES } from "./reviewSchema.mjs";

const AVISO =
  "Rules for this review: the project check has already passed; do not run it or ask anyone to run it. You only read and point out; do not edit anything, do not leave this folder, and do not read .env, keys or certificates. The response goes in the schema format, in place of the final lines your agent describes (STATUS, findings in text): fill in veredito (PASSOU, FALHOU or NAO_PROVADO), the findings with arquivo, linha (1 or more, or null), defeito, correcao and bloqueia, and what you could not check.";

const CRITERIO =
  `Verdict criterion:
- bloqueia=true only for a defect that makes the part fail the task or the "done when", loses data, opens a security hole, or breaks a standard rule within the files the part may touch.
- An improvement, validation or requirement nobody asked for, and what would require changing files outside the part's files, go as a finding with bloqueia=false: they are observations and do not fail the review.
- FALHOU requires at least one finding with bloqueia=true. Without any, the verdict is PASSOU (the observations may go along).
- Not having run the code is not a caveat: the check has already passed. If there is missing evidence that could hide a blocking defect, the verdict is NAO_PROVADO, and naoConferido says what was missing.`;

const CRITERIO_DA_RE_REVISAO =
  "In a re-review, judge only the earlier findings (RESOLVIDO or NÃO RESOLVIDO, and what was not resolved and blocks becomes a finding with bloqueia=true) and what the fix brought new. Do not look for a new defect in what the fix did not touch.";

/**
 * @param {{ parte: { tarefa: string, pronto: string, arquivos?: string[] }, diff: string, modo: string, achadosAnteriores?: { arquivo: string, linha: number | null, defeito: string, correcao: string }[] }} request
 */
export function buildReviewPrompt({ parte, diff, modo, achadosAnteriores }) {
  if (!REVIEW_MODES.includes(modo)) throw new Error(`unknown review mode: ${modo}`);
  return [
    AVISO,
    `Mode: ${modo}`,
    CRITERIO,
    modo === "re-revisao" ? CRITERIO_DA_RE_REVISAO : null,
    `Task of the part:\n${parte.tarefa}`,
    `Done when:\n${parte.pronto}`,
    lista("Files the part may touch:", parte.arquivos),
    findingsBlock("The earlier findings to check are", achadosAnteriores),
    delimitAsData("The diff to review is", diff),
  ].filter(Boolean).join("\n\n");
}
