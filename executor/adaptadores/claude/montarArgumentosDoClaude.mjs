// Monta a lista de argumentos do claude (sem shell). O prompt vai pelo stdin, não aqui. Sem acceptEdits nem bypass: as
// permissões vêm só do --allowedTools, e o que não está nele o modo "default" nega (o --restricted e o --setting-sources ""
// tiram qualquer regra herdada do usuário ou do projeto). Função pura.
import { ferramentasDoClaude } from "../../agentes/paraClaude.mjs";
import { validarTamanhoDaLinha } from "../comum/validarTamanhoDaLinha.mjs";
import { montarAgenteJson } from "./montarAgenteJson.mjs";
import { montarRegrasDePermissao } from "./montarRegrasDePermissao.mjs";

/**
 * @param {{ agente: import("../../agentes/validarAgente.mjs").Agente, esquema: object, caminhoDoPadrao: string, check?: string }} entrada
 * @returns {string[]}
 */
export function montarArgumentosDoClaude({ agente, esquema, caminhoDoPadrao, check }) {
  const ferramentas = ferramentasDoClaude(agente);
  const argumentos = [
    "-p",
    "--restricted",
    "--strict-mcp-config",
    "--setting-sources", "",
    "--permission-mode", "default",
    "--agents", montarAgenteJson(agente),
    "--agent", agente.nome,
    "--tools", [...ferramentas, "StructuredOutput"].join(","),
    "--allowedTools", ...montarRegrasDePermissao({ ferramentas, check }),
    "--append-system-prompt-file", caminhoDoPadrao,
    "--output-format", "json",
    "--json-schema", JSON.stringify(esquema),
    "--no-session-persistence",
  ];
  validarTamanhoDaLinha("claude", argumentos);
  return argumentos;
}
