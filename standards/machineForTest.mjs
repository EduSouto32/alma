// Uma máquina inteira numa pasta temporária: uma soulAgents clonada e uma casa vazia. Usada só pelos testes.
import { mkdirSync, mkdtempSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { locationsOf } from "./targets.mjs";

export const STANDARD = `# CLAUDE.md\n\n## O padrão\n\n${"Padrão world-class em todas as camadas. ".repeat(10)}\n\n@EU.md\n`;
export const OWNER_MODEL = "# Quem eu sou\n\n<!-- Escreva aqui. -->\n";

/** @returns os locais da máquina, com a soulAgents clonada (sem EU.md) e a casa vazia */
export function machineForTest(prefixo) {
  const raiz = realpathSync.native(mkdtempSync(join(tmpdir(), `soul-agents-${prefixo}-`)));
  const soulAgents = join(raiz, "soul-agents");
  for (const pasta of [".git", "claude/agents", "standards"]) mkdirSync(join(soulAgents, pasta), { recursive: true });
  writeFileSync(join(soulAgents, "CLAUDE.md"), STANDARD);
  writeFileSync(join(soulAgents, "OWNER.example.md"), OWNER_MODEL);
  const casa = join(raiz, "casa");
  mkdirSync(casa);
  return { raiz, ...locationsOf({ soulAgents, casa, dadosDosApps: join(casa, "dados") }) };
}
