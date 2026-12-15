#!/usr/bin/env node
// node executor/generateAgents.mjs: generates claude/agents/<name>.md from the neutral source in agents/. Exits with 1 if any agent is invalid.

import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { readAgents } from "./agents/readAgents.mjs";
import { forClaude } from "./agents/forClaude.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const { erros, agentes } = await readAgents(join(root, "agents"));

if (erros.length > 0) {
  console.error(`Invalid agents (${erros.length} ${erros.length === 1 ? "error" : "errors"}):`);
  for (const error of erros) console.error(`- ${error}`);
  process.exit(1);
}
for (const agent of agentes) await writeFile(join(root, "claude", "agents", `${agent.nome}.md`), forClaude(agent));
console.log(`${agentes.length} agents generated in claude/agents/.`);
