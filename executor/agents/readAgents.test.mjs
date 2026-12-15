import assert from "node:assert/strict";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { agentText } from "./agentForTest.mjs";
import { readAgents } from "./readAgents.mjs";

test("a missing folder becomes an error in the list, without throwing", async () => {
  const { agentes, erros } = await readAgents(join(tmpdir(), "agentes-que-nao-existe"));
  assert.deepEqual(agentes, []);
  assert.match(erros[0], /agentes-que-nao-existe: could not read the folder \(ENOENT\)/);
});

test("reads the .md files of the folder, sorted, and gathers the errors of all of them", async () => {
  const folder = await mkdtemp(join(tmpdir(), "agentes-"));
  await writeFile(join(folder, "exemplo.md"), agentText());
  await writeFile(join(folder, "ruim.md"), agentText({ porte: "x" }));
  await writeFile(join(folder, "notas.txt"), "ignored");
  const { agentes, erros } = await readAgents(folder);
  assert.deepEqual(agentes.map((a) => a.nome), ["exemplo"]);
  assert.equal(erros.length, 2);
});
