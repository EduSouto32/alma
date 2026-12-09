// Uma máquina inteira numa pasta temporária: uma alma clonada e uma casa vazia. Usada só pelos testes.
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { locaisDe } from "./destinos.mjs";

export const PADRAO = `# CLAUDE.md\n\n## O padrão\n\n${"Padrão world-class em todas as camadas. ".repeat(10)}\n\n@EU.md\n`;
export const MODELO_DO_EU = "# Quem eu sou\n\n<!-- Escreva aqui. -->\n";

/** @returns os locais da máquina, com a alma clonada (sem EU.md) e a casa vazia */
export function maquinaParaTeste(prefixo) {
  const raiz = mkdtempSync(join(tmpdir(), `alma-${prefixo}-`));
  const alma = join(raiz, "alma");
  for (const pasta of [".git", "claude/agents", "opencode/agents", "padroes"]) mkdirSync(join(alma, pasta), { recursive: true });
  writeFileSync(join(alma, "CLAUDE.md"), PADRAO);
  writeFileSync(join(alma, "EU.exemplo.md"), MODELO_DO_EU);
  writeFileSync(join(alma, "opencode", "opencode.jsonc"), '{ "instructions": ["{{ALMA}}/CLAUDE.md", "{{ALMA}}/EU.md"] }\n');
  const casa = join(raiz, "casa");
  mkdirSync(casa);
  return { raiz, ...locaisDe({ alma, casa, dadosDosApps: join(casa, "dados") }) };
}
