import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { readAgents } from "./readAgents.mjs";
import { forClaude } from "./forClaude.mjs";

const root = fileURLToPath(new URL("../../", import.meta.url));

test("the source in agents/ is valid", async () => {
  const { errors, agents } = await readAgents(`${root}agents`);
  assert.deepEqual(errors, []);
  assert.ok(agents.length > 0);
});

test("claude/agents/ is exactly what the generator produces (no outdated or leftover copy)", async () => {
  const { agents } = await readAgents(`${root}agents`);
  for (const agent of agents) {
    const message = `claude/agents/${agent.name}.md is missing or outdated: run node executor/generateAgents.mjs`;
    const written = await readFile(`${root}claude/agents/${agent.name}.md`, "utf8").catch(() => null);
    assert.equal(written, forClaude(agent), message);
  }
  const written = (await readdir(`${root}claude/agents`)).sort();
  assert.deepEqual(written, agents.map((a) => `${a.name}.md`).sort());
});
