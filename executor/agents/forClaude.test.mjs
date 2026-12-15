import assert from "node:assert/strict";
import { test } from "node:test";
import { agentText } from "./agentForTest.mjs";
import { claudeTools, claudeModel, forClaude } from "./forClaude.mjs";
import { validateAgent } from "./validateAgent.mjs";

const agentWith = (overrides) => validateAgent(agentText(overrides), "exemplo").agente;

test("expands each capability in the order of the source and translates the size", () => {
  const output = forClaude(agentWith({ ferramentas: "terminal, ler, editar, buscar", porte: "medio" }));
  assert.match(output, /^tools: Bash, Read, Edit, Write, Grep, Glob$/m);
  assert.match(output, /^model: sonnet$/m);
});

test("size leve becomes haiku", () => {
  assert.match(forClaude(agentWith({})), /^model: haiku$/m);
});

test("the frontmatter is followed by the generated-file notice and the body", () => {
  const output = forClaude(agentWith({}));
  assert.equal(
    output,
    "---\nname: exemplo\ndescription: Does the example.\ntools: Read, Grep, Glob\nmodel: haiku\n---\n" +
      "<!-- Gerado de agents/exemplo.md por executor/generateAgents.mjs. Edite lá, não aqui. -->\n\nYou do the work.\n",
  );
});

test("claudeTools and claudeModel give the list and the model the agent file uses", () => {
  const agent = agentWith({ ferramentas: "buscar, terminal", porte: "leve" });
  assert.deepEqual(claudeTools(agent), ["Grep", "Glob", "Bash"]);
  assert.equal(claudeModel(agent), "haiku");
});
