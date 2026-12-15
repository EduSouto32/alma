import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { readAgents } from "./readAgents.mjs";
import { forClaude } from "./forClaude.mjs";

const raiz = fileURLToPath(new URL("../../", import.meta.url));

test("a fonte em agents/ é válida", async () => {
  const { erros, agentes } = await readAgents(`${raiz}agents`);
  assert.deepEqual(erros, []);
  assert.ok(agentes.length > 0);
});

test("claude/agents/ é exatamente o que o gerador produz (nenhuma cópia desatualizada ou sobrando)", async () => {
  const { agentes } = await readAgents(`${raiz}agents`);
  for (const agente of agentes) {
    const mensagem = `claude/agents/${agente.nome}.md está ausente ou desatualizado: rode node executor/generateAgents.mjs`;
    const gravado = await readFile(`${raiz}claude/agents/${agente.nome}.md`, "utf8").catch(() => null);
    assert.equal(gravado, forClaude(agente), mensagem);
  }
  const gravados = (await readdir(`${raiz}claude/agents`)).sort();
  assert.deepEqual(gravados, agentes.map((a) => `${a.nome}.md`).sort());
});
