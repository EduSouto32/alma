// Where each thing lives: the soul-agents (this repository) and the place of each AI agent on the machine.
// New agent on the machine? Add a line to `destinos`; the rest of the script already takes care of it.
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
export function locationsOf({ soulAgents, casa, dadosDosApps }) {
  const claudeForaDoOrca = join(casa, ".claude");
  const pastaDeGanchos = join(claudeForaDoOrca, "hooks");
  return {
    soulAgents,
    casa,
    /** The standard: the single source of everything the agents read. */
    fonte: join(soulAgents, "CLAUDE.md"),
    /** What belongs only to whoever uses this soul-agents (outside Git), and the template it is born from. */
    eu: join(soulAgents, "EU.md"),
    modeloDoEu: join(soulAgents, "OWNER.example.md"),
    /** Only the agent whose folder exists (is installed) receives a copy. */
    destinos: [
      { agente: "Codex", pasta: join(casa, ".codex"), arquivo: "AGENTS.md" },
      { agente: "Gemini and Antigravity", pasta: join(casa, ".gemini"), arquivo: "GEMINI.md" },
      { agente: "GitHub Copilot", pasta: join(casa, ".copilot"), arquivo: "copilot-instructions.md" },
      { agente: "Qwen Code", pasta: join(casa, ".qwen"), arquivo: "QWEN.md" },
      { agente: "Cursor", pasta: join(casa, ".cursor"), arquivo: "AGENTS.md" },
      { agente: "Windsurf", pasta: join(casa, ".codeium", "windsurf", "memories"), arquivo: "global_rules.md" },
    ],
    /** Claude account profiles in Orca: each one has its own configuration folder. */
    perfisDoOrca: join(dadosDosApps, "orca", "claude-profiles"),
    /** Claude Code outside Orca. */
    claudeForaDoOrca,
    agentesDoClaude: join(soulAgents, "claude", "agents"),
    /**
     * The soul-agents skills, linked into the skills folder of each installed agent. The Orca profiles inherit the Claude one.
     */
    skills: {
      daAlma: join(soulAgents, "skills"),
      pastas: [
        join(claudeForaDoOrca, "skills"),
        join(casa, ".codex", "skills"),
        join(casa, ".gemini", "skills"),
        join(casa, ".copilot", "skills"),
      ],
    },
    /** The shared memory of all agents on this machine: one folder per repository. */
    sharedMemory: join(casa, "memoria"),
    /** Hooks installed here and carried to every Orca profile. */
    pastaDeGanchos,
    script: join(soulAgents, "standards", "sync.mjs"),
  };
}

/** This machine's locations. */
export function machineLocations() {
  const home = homedir();
  return locationsOf({ soulAgents: SOUL_AGENTS, casa: home, dadosDosApps: appsDataFolder(process.platform, process.env, home) });
}
