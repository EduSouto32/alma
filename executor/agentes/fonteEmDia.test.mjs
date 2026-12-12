import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { lerAgentes } from "./lerAgentes.mjs";
import { paraClaude } from "./paraClaude.mjs";

const raiz = fileURLToPath(new URL("../../", import.meta.url));

test("a fonte em agentes/ é válida", async () => {
  const { erros, agentes } = await lerAgentes(`${raiz}agentes`);
  assert.deepEqual(erros, []);
  assert.ok(agentes.length > 0);
});

test("claude/agents/ é exatamente o que o gerador produz (nenhuma cópia desatualizada ou sobrando)", async () => {
  const { agentes } = await lerAgentes(`${raiz}agentes`);
  for (const agente of agentes) {
    const mensagem = `claude/agents/${agente.nome}.md está ausente ou desatualizado: rode node executor/gerarAgentes.mjs`;
    const gravado = await readFile(`${raiz}claude/agents/${agente.nome}.md`, "utf8").catch(() => null);
    assert.equal(gravado, paraClaude(agente), mensagem);
  }
  const gravados = (await readdir(`${raiz}claude/agents`)).sort();
  assert.deepEqual(gravados, agentes.map((a) => `${a.nome}.md`).sort());
});
