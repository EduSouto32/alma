// Where each thing lives: the soul-agents (this repository) and the place of each AI agent on the machine.
// New agent on the machine? Add a line to `destinations`; the rest of the script already takes care of it.
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/** The folder of this repository, wherever it was cloned (this file lives in <soul-agents>/standards). */
const SOUL_AGENTS = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/**
 * Where desktop apps (Electron, such as Orca) keep their data: the same rule as `app.getPath("appData")`.
 * Pure function: the platform and the environment come in as parameters.
 */
export function appsDataFolder(platform, environment, home) {
  if (platform === "win32") return environment.APPDATA ?? join(home, "AppData", "Roaming");
  if (platform === "darwin") return join(home, "Library", "Application Support");
  return environment.XDG_CONFIG_HOME ?? join(home, ".config");
}

/** Every path the sync and the installer use, from the soul-agents, the home and the apps data folder. */
export function locationsOf({ soulAgents, home, appData }) {
  const claudeOutsideOrca = join(home, ".claude");
  const hooksFolder = join(claudeOutsideOrca, "hooks");
  return {
    soulAgents,
    home,
    /** The standard: the single source of everything the agents read. */
    source: join(soulAgents, "CLAUDE.md"),
    /** What belongs only to whoever uses this soul-agents (outside Git), and the template it is born from. */
    ownerFile: join(soulAgents, "OWNER.md"),
    /** Its name before the rename to English; the sync moves it to ownerFile. */
    legacyOwnerFile: join(soulAgents, "EU.md"),
    ownerTemplate: join(soulAgents, "OWNER.example.md"),
    /** Only the agent whose folder exists (is installed) receives a copy. */
    destinations: [
      { agent: "Codex", folder: join(home, ".codex"), file: "AGENTS.md" },
      { agent: "Gemini and Antigravity", folder: join(home, ".gemini"), file: "GEMINI.md" },
      { agent: "GitHub Copilot", folder: join(home, ".copilot"), file: "copilot-instructions.md" },
      { agent: "Qwen Code", folder: join(home, ".qwen"), file: "QWEN.md" },
      { agent: "Cursor", folder: join(home, ".cursor"), file: "AGENTS.md" },
      { agent: "Windsurf", folder: join(home, ".codeium", "windsurf", "memories"), file: "global_rules.md" },
    ],
    /** Claude account profiles in Orca: each one has its own configuration folder. */
    orcaProfiles: join(appData, "orca", "claude-profiles"),
    /** Claude Code outside Orca. */
    claudeOutsideOrca,
    claudeAgents: join(soulAgents, "claude", "agents"),
    /**
     * The soul-agents skills, linked into the skills folder of each installed agent. The Orca profiles inherit the Claude one.
     */
    skills: {
      ofSoulAgents: join(soulAgents, "skills"),
      folders: [
        join(claudeOutsideOrca, "skills"),
        join(home, ".codex", "skills"),
        join(home, ".gemini", "skills"),
        join(home, ".copilot", "skills"),
      ],
    },
    /** The shared memory of all agents on this machine: one folder per repository. */
    sharedMemory: join(home, "memory"),
    /** Its name before the rename to English; the sync moves it to sharedMemory. */
    legacySharedMemory: join(home, "memoria"),
    /** Hooks installed here and carried to every Orca profile. */
    hooksFolder,
    script: join(soulAgents, "standards", "sync.mjs"),
  };
}

/** This machine's locations. */
export function machineLocations() {
  const home = homedir();
  return locationsOf({ soulAgents: SOUL_AGENTS, home, appData: appsDataFolder(process.platform, process.env, home) });
}
