// Builds the text of a neutral-source agent for the tests; `swaps` (overrides) replaces frontmatter fields.

export function agentText(overrides = {}, body = "\nYou do the work.\n") {
  const fields = { name: "example", description: "Does the example.", tools: "read, search", size: "light", ...overrides };
  const lines = Object.entries(fields).filter(([, value]) => value !== undefined).map(([key, value]) => `${key}: ${value}`);
  return `---\n${lines.join("\n")}\n---\n${body}`;
}
