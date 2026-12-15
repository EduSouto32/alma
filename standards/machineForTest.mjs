// A whole machine in a temporary folder: a cloned soul-agents and an empty home. Used only by the tests.
import { mkdirSync, mkdtempSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { locationsOf } from "./targets.mjs";

export const STANDARD = `# CLAUDE.md\n\n## The standard\n\n${"Standard: world-class in every layer. ".repeat(10)}\n\n@EU.md\n`;
export const OWNER_MODEL = "# Who I am\n\n<!-- Write here. -->\n";

/** @returns the locations of the machine, with soul-agents cloned (no EU.md) and an empty home */
export function machineForTest(prefix) {
  const root = realpathSync.native(mkdtempSync(join(tmpdir(), `soul-agents-${prefix}-`)));
  const soulAgents = join(root, "soul-agents");
  for (const folder of [".git", "claude/agents", "standards"]) mkdirSync(join(soulAgents, folder), { recursive: true });
  writeFileSync(join(soulAgents, "CLAUDE.md"), STANDARD);
  writeFileSync(join(soulAgents, "OWNER.example.md"), OWNER_MODEL);
  const home = join(root, "casa");
  mkdirSync(home);
  return { raiz: root, ...locationsOf({ soulAgents, casa: home, dadosDosApps: join(home, "dados") }) };
}
