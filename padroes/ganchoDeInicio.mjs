// O gancho que roda a sincronização quando uma sessão do Claude começa. Função pura sobre o settings.json.
import { comGanchoDaAlma } from "./ganchoDaAlma.mjs";

/** O comando do gancho; `padroes/sincronizar.mjs` no caminho é o que identifica o nosso entre os outros. */
export function ganchoPara(script) {
  return { type: "command", command: "node", args: [script.replaceAll("\\", "/")], timeout: 30 };
}

/** @returns {{ settings: object, mudou: boolean }} */
export function comGanchoDeInicio(settings, script) {
  return comGanchoDaAlma(settings, { evento: "SessionStart", gancho: ganchoPara(script), marca: "padroes/sincronizar.mjs" });
}
