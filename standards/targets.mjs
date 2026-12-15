// Onde cada coisa mora: a soulAgents (este repositório) e o lugar de cada agente de IA na máquina.
// Agente novo na máquina? Acrescente uma linha em `destinos`; o resto do script já cuida dele.
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/** A pasta deste repositório, onde quer que ele tenha sido clonado (este arquivo mora em <soulAgents>/standards). */
const ALMA = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/**
 * Onde os aplicativos de desktop (Electron, como o Orca) guardam os dados: a mesma regra do `app.getPath("appData")`.
 * Função pura: a plataforma e o ambiente entram por parâmetro.
 */
export function appsDataFolder(plataforma, ambiente, casa) {
  if (plataforma === "win32") return ambiente.APPDATA ?? join(casa, "AppData", "Roaming");
  if (plataforma === "darwin") return join(casa, "Library", "Application Support");
  return ambiente.XDG_CONFIG_HOME ?? join(casa, ".config");
}

/** Todos os caminhos que a sincronização e o instalador usam, a partir da soulAgents, da casa e da pasta de dados dos apps. */
export function locationsOf({ soulAgents, casa, dadosDosApps }) {
  const claudeForaDoOrca = join(casa, ".claude");
  const pastaDeGanchos = join(claudeForaDoOrca, "hooks");
  return {
    soulAgents,
    casa,
    /** O padrão: a fonte única de tudo o que os agentes leem. */
    fonte: join(soulAgents, "CLAUDE.md"),
    /** O que é só de quem usa esta soulAgents (fora do Git), e o modelo de onde ele nasce. */
    eu: join(soulAgents, "EU.md"),
    modeloDoEu: join(soulAgents, "OWNER.example.md"),
    /** Só recebe cópia o agente cuja pasta existe (está instalado). */
    destinos: [
      { agente: "Codex", pasta: join(casa, ".codex"), arquivo: "AGENTS.md" },
      { agente: "Gemini e Antigravity", pasta: join(casa, ".gemini"), arquivo: "GEMINI.md" },
      { agente: "GitHub Copilot", pasta: join(casa, ".copilot"), arquivo: "copilot-instructions.md" },
      { agente: "Qwen Code", pasta: join(casa, ".qwen"), arquivo: "QWEN.md" },
      { agente: "Cursor", pasta: join(casa, ".cursor"), arquivo: "AGENTS.md" },
      { agente: "Windsurf", pasta: join(casa, ".codeium", "windsurf", "memories"), arquivo: "global_rules.md" },
    ],
    /** Perfis de conta do Claude no Orca: cada um tem a própria pasta de configuração. */
    perfisDoOrca: join(dadosDosApps, "orca", "claude-profiles"),
    /** O Claude Code fora do Orca. */
    claudeForaDoOrca,
    agentesDoClaude: join(soulAgents, "claude", "agents"),
    /**
     * As skills da soulAgents, ligadas na pasta de skills de cada agente instalado. Os perfis do Orca herdam a do Claude.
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
    /** A memória comum de todos os agentes desta máquina: uma pasta por repositório. */
    sharedMemory: join(casa, "memoria"),
    /** Ganchos instalados aqui e levados a todo perfil do Orca. */
    pastaDeGanchos,
    script: join(soulAgents, "standards", "sync.mjs"),
  };
}

/** Os locais desta máquina. */
export function machineLocations() {
  const casa = homedir();
  return locationsOf({ soulAgents: ALMA, casa, dadosDosApps: appsDataFolder(process.platform, process.env, casa) });
}
