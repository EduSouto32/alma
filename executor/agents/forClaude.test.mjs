import assert from "node:assert/strict";
import { test } from "node:test";
import { agentText } from "./agentForTest.mjs";
import { claudeTools, claudeModel, forClaude } from "./forClaude.mjs";
import { validateAgent } from "./validateAgent.mjs";

const agentWith = (overrides) => validateAgent(agentText(overrides), "example").agent;

test("expands each capability in the order of the source and translates the size", () => {
  const output = forClaude(agentWith({ tools: "terminal, read, edit, search", size: "medium" }));
  assert.match(output, /^tools: Bash, Read, Edit, Write, Grep, Glob$/m);
  assert.match(output, /^model: sonnet$/m);
});

test("size light becomes haiku", () => {
  assert.match(forClaude(agentWith({})), /^model: haiku$/m);
});

test("the frontmatter is followed by the generated-file notice and the body", () => {
  const output = forClaude(agentWith({}));
  assert.equal(
    output,
    "---\nname: example\ndescription: Does the example.\ntools: Read, Grep, Glob\nmodel: haiku\n---\n" +
      "<!-- Generated from agents/example.md by executor/generateAgents.mjs. Edit it there, not here. -->\n\nYou do the work.\n",
  );
});

test("claudeTools and claudeModel give the list and the model the agent file uses", () => {
  const agent = agentWith({ tools: "search, terminal", size: "light" });
  assert.deepEqual(claudeTools(agent), ["Grep", "Glob", "Bash"]);
  assert.equal(claudeModel(agent), "haiku");
});
