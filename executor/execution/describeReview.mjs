// The text of one review round for the part's summary: verdict, findings (file:line and defect) and what was not checked.
// A finding that does not block is an observation. Pure function.

/**
 * @param {string} title e.g.: "review", "re-review"
 * @param {{ verdict: string, findings: { file: string, line: number | null, defect: string, blocks: boolean }[], notChecked: string }} review
 */
export function describeReview(title, { verdict, findings, notChecked }) {
  const lines = [`${title}: ${verdict}`];
  for (const { file, line, defect, blocks } of findings) {
    const place = line === null || line === undefined ? file : `${file}:${line}`;
    lines.push(`- ${blocks ? "" : "observation: "}${place} ${defect}`);
  }
  if (typeof notChecked === "string" && notChecked.trim() !== "") lines.push(`not checked: ${notChecked.trim()}`);
  return lines.join("\n");
}
