// Builds the text of a neutral-source agent for the tests; `trocas` (overrides) replaces frontmatter fields.

export function agentText(overrides = {}, body = "\nYou do the work.\n") {
  const fields = { nome: "exemplo", descricao: "Does the example.", ferramentas: "ler, buscar", porte: "leve", ...overrides };
  const lines = Object.entries(fields).filter(([, value]) => value !== undefined).map(([key, value]) => `${key}: ${value}`);
  return `---\n${lines.join("\n")}\n---\n${body}`;
}
