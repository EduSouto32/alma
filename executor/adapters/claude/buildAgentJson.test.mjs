import assert from "node:assert/strict";
import { test } from "node:test";
import { withTerminal } from "./claudeAgentForTest.mjs";
import { buildAgentJson } from "./buildAgentJson.mjs";

test("includes description, prompt, tools with StructuredOutput and model, under the agent's name", () => {
  const agent = withTerminal();
  assert.deepEqual(JSON.parse(buildAgentJson(agent)), {
    implementer: {
      description: agent.description,
      prompt: "You implement.",
      tools: ["Read", "Grep", "Glob", "Edit", "Write", "Bash", "StructuredOutput"],
      model: "sonnet",
    },
  });
});
