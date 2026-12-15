// The default commit message for the promotion: the plan's goal and the list of parts. Pure function.

/** @param {{ id: string, objetivo: string, partes: { id: string, papel: string }[] }} registro */
export function buildPromotionMessage({ id, objetivo, partes }) {
  const lines = partes.map((part) => `- ${part.id} (${part.papel})`);
  return `${objetivo.trim()}\n\nParts of execution ${id}:\n${lines.join("\n")}\n`;
}
