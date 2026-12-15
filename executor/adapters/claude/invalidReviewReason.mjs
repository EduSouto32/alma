// Checks the reviewer's response against the schema and the verdict rule. Pure function.
// FALHOU requires at least one blocking finding; PASSOU cannot have any. The rest (observations) does not block.
import { VERDICTS } from "./reviewSchema.mjs";

const isText = (value) => typeof value === "string";

function reasonForFinding(finding, i) {
  if (finding === null || typeof finding !== "object" || Array.isArray(finding)) return `finding ${i}: is not an object`;
  if (!isText(finding.arquivo) || !isText(finding.defeito) || !isText(finding.correcao)) return `finding ${i}: arquivo, defeito and correcao must be text`;
  if (finding.linha !== null && !(Number.isInteger(finding.linha) && finding.linha >= 1)) return `finding ${i}: linha must be an integer from 1 up, or null`;
  if (typeof finding.bloqueia !== "boolean") return `finding ${i}: bloqueia must be true or false`;
  return null;
}

/** @returns {string | null} the reason the response is invalid, or null */
export function invalidReviewReason(response) {
  if (response === null || typeof response !== "object" || Array.isArray(response)) return "the response is not an object";
  if (!VERDICTS.includes(response.veredito)) return `invalid verdict: ${JSON.stringify(response.veredito)}`;
  if (!Array.isArray(response.achados)) return "achados must be a list";
  if (!isText(response.naoConferido)) return "naoConferido must be text";
  for (const [i, finding] of response.achados.entries()) {
    const reason = reasonForFinding(finding, i);
    if (reason) return reason;
  }
  const blocking = response.achados.some((finding) => finding.bloqueia);
  if (response.veredito === "FALHOU" && !blocking) return "the verdict is FALHOU, but no finding blocks";
  if (response.veredito === "PASSOU" && blocking) return "the verdict is PASSOU, but a finding blocks";
  return null;
}
