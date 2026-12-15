import assert from "node:assert/strict";
import { test } from "node:test";
import { agentText } from "./agentForTest.mjs";
import { claudeTools, claudeModel, forClaude } from "./forClaude.mjs";
import { validateAgent } from "./validateAgent.mjs";

const agenteCom = (trocas) => validateAgent(agentText(trocas), "exemplo").agente;

test("expande cada capacidade na ordem da fonte e traduz o porte", () => {
  const saida = forClaude(agenteCom({ ferramentas: "terminal, ler, editar, buscar", porte: "medio" }));
  assert.match(saida, /^tools: Bash, Read, Edit, Write, Grep, Glob$/m);
  assert.match(saida, /^model: sonnet$/m);
});

test("porte leve vira haiku", () => {
  assert.match(forClaude(agenteCom({})), /^model: haiku$/m);
});

test("o frontmatter vem seguido do aviso de arquivo gerado e do corpo", () => {
  const saida = forClaude(agenteCom({}));
  assert.equal(
    saida,
    "---\nname: exemplo\ndescription: Faz o exemplo.\ntools: Read, Grep, Glob\nmodel: haiku\n---\n" +
      "<!-- Gerado de agents/exemplo.md por executor/generateAgents.mjs. Edite lá, não aqui. -->\n\nVocê faz o trabalho.\n",
  );
});

test("claudeTools e claudeModel dão a lista e o modelo que o arquivo do agente usa", () => {
  const agente = agenteCom({ ferramentas: "buscar, terminal", porte: "leve" });
  assert.deepEqual(claudeTools(agente), ["Grep", "Glob", "Bash"]);
  assert.equal(claudeModel(agente), "haiku");
});
