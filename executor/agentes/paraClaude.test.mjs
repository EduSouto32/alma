import assert from "node:assert/strict";
import { test } from "node:test";
import { textoDeAgente } from "./agenteParaTeste.mjs";
import { ferramentasDoClaude, modeloDoClaude, paraClaude } from "./paraClaude.mjs";
import { validarAgente } from "./validarAgente.mjs";

const agenteCom = (trocas) => validarAgente(textoDeAgente(trocas), "exemplo").agente;

test("expande cada capacidade na ordem da fonte e traduz o porte", () => {
  const saida = paraClaude(agenteCom({ ferramentas: "terminal, ler, editar, buscar", porte: "medio" }));
  assert.match(saida, /^tools: Bash, Read, Edit, Write, Grep, Glob$/m);
  assert.match(saida, /^model: sonnet$/m);
});

test("porte leve vira haiku", () => {
  assert.match(paraClaude(agenteCom({})), /^model: haiku$/m);
});

test("o frontmatter vem seguido do aviso de arquivo gerado e do corpo", () => {
  const saida = paraClaude(agenteCom({}));
  assert.equal(
    saida,
    "---\nname: exemplo\ndescription: Faz o exemplo.\ntools: Read, Grep, Glob\nmodel: haiku\n---\n" +
      "<!-- Gerado de agentes/exemplo.md por executor/gerarAgentes.mjs. Edite lá, não aqui. -->\n\nVocê faz o trabalho.\n",
  );
});

test("ferramentasDoClaude e modeloDoClaude dão a lista e o modelo que o arquivo do agente usa", () => {
  const agente = agenteCom({ ferramentas: "buscar, terminal", porte: "leve" });
  assert.deepEqual(ferramentasDoClaude(agente), ["Grep", "Glob", "Bash"]);
  assert.equal(modeloDoClaude(agente), "haiku");
});
