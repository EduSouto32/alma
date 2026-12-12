// Adaptador puro: o agente neutro vira o arquivo de agente do Claude Code (frontmatter name/description/tools/model).

const FERRAMENTAS = Object.freeze({
  ler: ["Read"],
  buscar: ["Grep", "Glob"],
  editar: ["Edit", "Write"],
  terminal: ["Bash"],
});
const MODELOS = Object.freeze({ leve: "haiku", medio: "sonnet" });

/**
 * A ordem das ferramentas segue a da fonte; cada capacidade se expande no lugar dela.
 * @param {import("./validarAgente.mjs").Agente} agente
 * @returns {string}
 */
export function paraClaude(agente) {
  const tools = agente.ferramentas.flatMap((capacidade) => FERRAMENTAS[capacidade]).join(", ");
  const aviso = `<!-- Gerado de agentes/${agente.nome}.md por executor/gerarAgentes.mjs. Edite lá, não aqui. -->`;
  return `---\nname: ${agente.nome}\ndescription: ${agente.descricao}\ntools: ${tools}\nmodel: ${MODELOS[agente.porte]}\n---\n${aviso}\n${agente.corpo.startsWith("\n") ? "" : "\n"}${agente.corpo}`;
}
