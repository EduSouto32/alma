// As regras de --allowedTools do Claude: as ferramentas do agente sem o Bash puro e, se ele tem terminal,
// só o check e a leitura do git. Cada regra vai como um argumento. Função pura.
// As regras do terminal são EXATAS, sem ":*": o prefixo aceitaria argumento a mais, e `git diff --output=../x` escreveria
// fora da pasta, ou o check receberia opções que mudam o que ele faz. Exata, a regra só casa com o comando inteiro.
import { ErroDeCheckInvalidoDoClaude } from "./errosDoClaude.mjs";

const LEITURA_DO_GIT = Object.freeze(["Bash(git status)", "Bash(git status --short)", "Bash(git diff)", "Bash(git diff HEAD)"]);

function validarCheck(check) {
  if (typeof check !== "string" || check.trim() === "") throw new ErroDeCheckInvalidoDoClaude(check, "está vazio");
  if (/[()*\r\n]/.test(check)) throw new ErroDeCheckInvalidoDoClaude(check, "parênteses e quebra de linha quebram a regra, e * viraria curinga");
}

/**
 * @param {{ ferramentas: string[], check?: string }} entrada ferramentas já no nome do Claude (Read, Bash...)
 * @returns {string[]}
 * @throws {ErroDeCheckInvalidoDoClaude} só quando o agente tem terminal e o check é dado e inválido
 */
export function montarRegrasDePermissao({ ferramentas, check }) {
  const regras = ferramentas.filter((ferramenta) => ferramenta !== "Bash");
  if (!ferramentas.includes("Bash")) return regras;
  if (check !== undefined) {
    validarCheck(check);
    regras.push(`Bash(${check.trim()})`);
  }
  return [...regras, ...LEITURA_DO_GIT];
}
