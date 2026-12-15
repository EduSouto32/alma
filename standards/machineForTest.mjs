// A whole machine in a temporary folder: a cloned soul-agents and an empty home. Used only by the tests.
import { mkdirSync, mkdtempSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { locationsOf } from "./targets.mjs";

export const STANDARD = `# CLAUDE.md\n\n## The standard\n\n${"Standard: world-class in every layer. ".repeat(10)}\n`;

/** @returns the locations of the machine, with soul-agents cloned and an empty home */
export function machineForTest(prefix) {
  const root = realpathSync.native(mkdtempSync(join(tmpdir(), `soul-agents-${prefix}-`)));
  const soulAgents = join(root, "soul-agents");
  for (const folder of [".git", "claude/agents", "standards"]) mkdirSync(join(soulAgents, folder), { recursive: true });
  writeFileSync(join(soulAgents, "CLAUDE.md"), STANDARD);
  const home = join(root, "home");
  mkdirSync(home);
  return { root, ...locationsOf({ soulAgents, home, appData: join(home, "data") }) };
}
