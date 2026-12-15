import assert from "node:assert/strict";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { agentText } from "./agentForTest.mjs";
import { readAgents } from "./readAgents.mjs";

test("a missing folder becomes an error in the list, without throwing", async () => {
  const { agents, errors } = await readAgents(join(tmpdir(), "nonexistent-agents"));
  assert.deepEqual(agents, []);
  assert.match(errors[0], /nonexistent-agents: could not read the folder \(ENOENT\)/);
});

test("reads the .md files of the folder, sorted, and gathers the errors of all of them", async () => {
  const folder = await mkdtemp(join(tmpdir(), "agents-"));
  await writeFile(join(folder, "example.md"), agentText());
  await writeFile(join(folder, "bad.md"), agentText({ size: "x" }));
  await writeFile(join(folder, "notes.txt"), "ignored");
  const { agents, errors } = await readAgents(folder);
  assert.deepEqual(agents.map((a) => a.name), ["example"]);
  assert.equal(errors.length, 2);
});
