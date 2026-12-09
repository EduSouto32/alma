// Onde cada coisa mora: a alma (este repositório) e o lugar de cada agente de IA na máquina.
// Agente novo na máquina? Acrescente uma linha em DESTINOS; o resto do script já cuida dele.
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const casa = homedir();

/** A pasta deste repositório, onde quer que ele tenha sido clonado (este arquivo mora em <alma>/padroes). */
export const ALMA = resolve(dirname(fileURLToPath(import.meta.url)), "..");

export const CASA = casa;

/** O padrão: a fonte única de tudo o que os agentes leem. */
export const FONTE = join(ALMA, "CLAUDE.md");

/** Só recebe cópia o agente cuja pasta existe (está instalado). */
export const DESTINOS = [
  { agente: "Codex", pasta: join(casa, ".codex"), arquivo: "AGENTS.md" },
  { agente: "Gemini e Antigravity", pasta: join(casa, ".gemini"), arquivo: "GEMINI.md" },
  { agente: "GitHub Copilot", pasta: join(casa, ".copilot"), arquivo: "copilot-instructions.md" },
  { agente: "Qwen Code", pasta: join(casa, ".qwen"), arquivo: "QWEN.md" },
  { agente: "Cursor", pasta: join(casa, ".cursor"), arquivo: "AGENTS.md" },
  { agente: "Windsurf", pasta: join(casa, ".codeium", "windsurf", "memories"), arquivo: "global_rules.md" },
];

/** O OpenCode: configuração gerada a partir do modelo da alma, e os agentes ligados à pasta da alma. */
export const OPENCODE = {
  pasta: join(casa, ".config", "opencode"),
  configuracao: join(casa, ".config", "opencode", "opencode.jsonc"),
  modelo: join(ALMA, "opencode", "opencode.jsonc"),
  agentes: join(casa, ".config", "opencode", "agents"),
  agentesDaAlma: join(ALMA, "opencode", "agents"),
};

/** Perfis de conta do Claude no Orca: cada um tem a própria pasta de configuração. */
export const PERFIS_DO_ORCA = join(process.env.APPDATA ?? join(casa, "AppData", "Roaming"), "orca", "claude-profiles");

/** O Claude Code fora do Orca. */
export const CLAUDE_FORA_DO_ORCA = join(casa, ".claude");

export const AGENTES_DO_CLAUDE = join(ALMA, "claude", "agents");

/** Ganchos instalados aqui (ex.: HM Orbit) e levados a todo perfil do Orca. */
export const PASTA_DE_GANCHOS = join(casa, ".claude", "hooks");

// As leis do HM Orbit: o Claude recebe por gancho; os outros agentes, no fim da cópia.
export const REGRAS_DO_ORBIT = join(PASTA_DE_GANCHOS, "hm-orbit", "ORBIT.md");

export const ESTE_SCRIPT = join(ALMA, "padroes", "sincronizar.mjs");
