// O gancho que avisa a sessão principal quando ela explora ou escreve muito sem delegar. Função pura sobre o settings.json.
import { comGanchoDaAlma } from "./ganchoDaAlma.mjs";

/** Só as ferramentas que o aviso conta: nas outras, o gancho nem roda. */
const FERRAMENTAS = "Read|Edit|Write|Bash|PowerShell|Agent|Task";

/** @returns {{ settings: object, mudou: boolean }} */
export function comGanchoDeDelegacao(settings, script) {
  return comGanchoDaAlma(settings, {
    evento: "PostToolUse",
    matcher: FERRAMENTAS,
    gancho: { type: "command", command: "node", args: [script.replaceAll("\\", "/")], timeout: 10 },
    marca: "delegacao/avisar.mjs",
  });
}
