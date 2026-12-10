// Onde cada coisa mora: a alma (este repositório) e o lugar de cada agente de IA na máquina.
// Agente novo na máquina? Acrescente uma linha em `destinos`; o resto do script já cuida dele.
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/** A pasta deste repositório, onde quer que ele tenha sido clonado (este arquivo mora em <alma>/padroes). */
const ALMA = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/**
 * Onde os aplicativos de desktop (Electron, como o Orca) guardam os dados: a mesma regra do `app.getPath("appData")`.
 * Função pura: a plataforma e o ambiente entram por parâmetro.
 */
export function pastaDeDadosDosApps(plataforma, ambiente, casa) {
  if (plataforma === "win32") return ambiente.APPDATA ?? join(casa, "AppData", "Roaming");
  if (plataforma === "darwin") return join(casa, "Library", "Application Support");
  return ambiente.XDG_CONFIG_HOME ?? join(casa, ".config");
}

/** Todos os caminhos que a sincronização e o instalador usam, a partir da alma, da casa e da pasta de dados dos apps. */
export function locaisDe({ alma, casa, dadosDosApps }) {
  const claudeForaDoOrca = join(casa, ".claude");
  const pastaDeGanchos = join(claudeForaDoOrca, "hooks");
  return {
    alma,
    casa,
    /** O padrão: a fonte única de tudo o que os agentes leem. */
    fonte: join(alma, "CLAUDE.md"),
    /** O que é só de quem usa esta alma (fora do Git), e o modelo de onde ele nasce. */
    eu: join(alma, "EU.md"),
    modeloDoEu: join(alma, "EU.exemplo.md"),
    /** Só recebe cópia o agente cuja pasta existe (está instalado). */
    destinos: [
      { agente: "Codex", pasta: join(casa, ".codex"), arquivo: "AGENTS.md" },
      { agente: "Gemini e Antigravity", pasta: join(casa, ".gemini"), arquivo: "GEMINI.md" },
      { agente: "GitHub Copilot", pasta: join(casa, ".copilot"), arquivo: "copilot-instructions.md" },
      { agente: "Qwen Code", pasta: join(casa, ".qwen"), arquivo: "QWEN.md" },
      { agente: "Cursor", pasta: join(casa, ".cursor"), arquivo: "AGENTS.md" },
      { agente: "Windsurf", pasta: join(casa, ".codeium", "windsurf", "memories"), arquivo: "global_rules.md" },
    ],
    /** O OpenCode: configuração e ferramentas geradas dos modelos da alma, e os agentes ligados à pasta da alma. */
    opencode: {
      pasta: join(casa, ".config", "opencode"),
      configuracao: join(casa, ".config", "opencode", "opencode.jsonc"),
      modelo: join(alma, "opencode", "opencode.jsonc"),
      agentes: join(casa, ".config", "opencode", "agents"),
      agentesDaAlma: join(alma, "opencode", "agents"),
      ferramentas: join(casa, ".config", "opencode", "tools"),
      ferramentasDaAlma: join(alma, "opencode", "tools"),
    },
    /** Perfis de conta do Claude no Orca: cada um tem a própria pasta de configuração. */
    perfisDoOrca: join(dadosDosApps, "orca", "claude-profiles"),
    /** O Claude Code fora do Orca. */
    claudeForaDoOrca,
    agentesDoClaude: join(alma, "claude", "agents"),
    /**
     * As skills da alma, ligadas na pasta de skills de cada agente instalado. Os perfis do Orca herdam a do Claude, e o
     * OpenCode já lê ~/.claude/skills: ligar também em ~/.config/opencode/skills duplicaria cada skill nele.
     */
    skills: {
      daAlma: join(alma, "skills"),
      pastas: [
        join(claudeForaDoOrca, "skills"),
        join(casa, ".codex", "skills"),
        join(casa, ".gemini", "skills"),
        join(casa, ".copilot", "skills"),
      ],
    },
    /** Ganchos instalados aqui e levados a todo perfil do Orca. */
    pastaDeGanchos,
    script: join(alma, "padroes", "sincronizar.mjs"),
  };
}

/** Os locais desta máquina. */
export function locaisDaMaquina() {
  const casa = homedir();
  return locaisDe({ alma: ALMA, casa, dadosDosApps: pastaDeDadosDosApps(process.platform, process.env, casa) });
}
