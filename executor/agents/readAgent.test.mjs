import assert from "node:assert/strict";
import { test } from "node:test";
import { agentText } from "./agentForTest.mjs";
import { readAgent } from "./readAgent.mjs";

test("reads and validates using the file name", async () => {
  const result = await readAgent("agents/example.md", async () => agentText());
  assert.equal(result.valid, true);
});

test("a file that does not exist becomes an error with the path", async () => {
  const result = await readAgent("missing/agent.md");
  assert.equal(result.valid, false);
  assert.match(result.errors[0], /missing\/agent\.md: could not read \(ENOENT\)/);
});

test("validation errors carry the path", async () => {
  const result = await readAgent("agents/other.md", async () => agentText());
  assert.match(result.errors[0], /^agents\/other\.md: name `example` differs/);
});
