import assert from "node:assert/strict";
import { test } from "node:test";
import { agentText } from "./agentForTest.mjs";
import { readAgent } from "./readAgent.mjs";

test("reads and validates using the file name", async () => {
  const result = await readAgent("agents/exemplo.md", async () => agentText());
  assert.equal(result.valido, true);
});

test("a file that does not exist becomes an error with the path", async () => {
  const result = await readAgent("nao/existe.md");
  assert.equal(result.valido, false);
  assert.match(result.erros[0], /nao\/existe\.md: could not read \(ENOENT\)/);
});

test("validation errors carry the path", async () => {
  const result = await readAgent("agents/outro.md", async () => agentText());
  assert.match(result.erros[0], /^agents\/outro\.md: name `exemplo` differs/);
});
