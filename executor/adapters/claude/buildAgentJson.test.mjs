import assert from "node:assert/strict";
import { test } from "node:test";
import { withTerminal } from "./claudeAgentForTest.mjs";
import { buildAgentJson } from "./buildAgentJson.mjs";

test("leva description, prompt, tools com StructuredOutput e model, sob o nome do agente", () => {
  const agente = withTerminal();
  assert.deepEqual(JSON.parse(buildAgentJson(agente)), {
    implementer: {
      description: agente.descricao,
      prompt: "Você implementa.",
      tools: ["Read", "Grep", "Glob", "Edit", "Write", "Bash", "StructuredOutput"],
      model: "sonnet",
    },
  });
});
