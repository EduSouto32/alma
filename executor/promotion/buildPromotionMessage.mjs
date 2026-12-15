// The default commit message for the promotion: the plan's goal and the list of parts. Pure function.

/** @param {{ id: string, objective: string, parts: { id: string, role: string }[] }} record */
export function buildPromotionMessage({ id, objective, parts }) {
  const lines = parts.map((part) => `- ${part.id} (${part.role})`);
  return `${objective.trim()}\n\nParts of execution ${id}:\n${lines.join("\n")}\n`;
}
