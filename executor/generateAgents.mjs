#!/usr/bin/env node
// node executor/generateAgents.mjs: gera claude/agents/<nome>.md a partir da fonte neutra em agents/. Sai com 1 se algum agente não serve.

import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { readAgents } from "./agents/readAgents.mjs";
import { forClaude } from "./agents/forClaude.mjs";

const raiz = fileURLToPath(new URL("..", import.meta.url));
const { erros, agentes } = await readAgents(join(raiz, "agents"));

if (erros.length > 0) {
  console.error(`Agentes inválidos (${erros.length} ${erros.length === 1 ? "erro" : "erros"}):`);
  for (const erro of erros) console.error(`- ${erro}`);
  process.exit(1);
}
for (const agente of agentes) await writeFile(join(raiz, "claude", "agents", `${agente.nome}.md`), forClaude(agente));
console.log(`${agentes.length} agentes gerados em claude/agents/.`);
