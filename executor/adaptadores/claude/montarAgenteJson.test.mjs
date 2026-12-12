import assert from "node:assert/strict";
import { test } from "node:test";
import { comTerminal } from "./agenteDoClaudeParaTeste.mjs";
import { montarAgenteJson } from "./montarAgenteJson.mjs";

test("leva description, prompt, tools com StructuredOutput e model, sob o nome do agente", () => {
  const agente = comTerminal();
  assert.deepEqual(JSON.parse(montarAgenteJson(agente)), {
    implementador: {
      description: agente.descricao,
      prompt: "Você implementa.",
      tools: ["Read", "Grep", "Glob", "Edit", "Write", "Bash", "StructuredOutput"],
      model: "sonnet",
    },
  });
});
