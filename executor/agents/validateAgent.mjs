// Validates an agent of the neutral source. Returns all errors at once; only with zero errors does it return the agent.

import { FIELDS, CAPABILITIES, SIZES } from "./capabilities.mjs";
import { readFrontmatter } from "./readFrontmatter.mjs";

/**
 * @typedef {{ name: string, description: string, tools: string[], size: string, body: string }} Agent
 * @param {string} text the file content
 * @param {string} fileName the name without the extension
 * @returns {{ valid: boolean, errors: string[], agent: Agent | null }}
 */
export function validateAgent(text, fileName) {
  const { fields, body, errors } = readFrontmatter(text);

  for (const field of Object.keys(fields)) {
    if (!FIELDS.includes(field)) errors.push(`unknown field: \`${field}\``);
  }
  for (const field of FIELDS) {
    if (!fields[field]) errors.push(`missing field: \`${field}\``);
  }

  if (fields.name && fields.name !== fileName) {
    errors.push(`name \`${fields.name}\` differs from the file \`${fileName}\``);
  }

  const tools = fields.tools ? fields.tools.split(",").map((f) => f.trim()) : [];
  for (const tool of tools) {
    if (!CAPABILITIES.includes(tool)) {
      errors.push(`invalid capability: \`${tool}\` (use ${CAPABILITIES.join(", ")})`);
    }
  }
  if (new Set(tools).size !== tools.length) errors.push("tools: repeated capability");

  if (fields.size && !SIZES.includes(fields.size)) {
    errors.push(`invalid size: \`${fields.size}\` (use ${SIZES.join(" or ")})`);
  }
  if (!body.trim()) errors.push("the body (the instructions) is empty");

  if (errors.length > 0) return { valid: false, errors, agent: null };
  return { valid: true, errors: [], agent: { name: fields.name, description: fields.description, tools, size: fields.size, body } };
}
