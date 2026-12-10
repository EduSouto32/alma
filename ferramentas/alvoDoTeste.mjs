// A pasta-alvo de um teste, como quem pediu escreveu, normalizada e presa dentro do projeto. Função pura.

/** Erro esperado: a pasta-alvo sai do projeto. */
export class AlvoForaDoProjeto extends Error {}

/** @returns {string} o caminho relativo com barra normal, sem `./` nem barra no fim; "." para a raiz */
export function alvoDoTeste(alvo = ".") {
  const partes = alvo.replaceAll("\\", "/").split("/").filter((parte) => parte !== "" && parte !== ".");
  if (/^([a-z]:|\/)/i.test(alvo.replaceAll("\\", "/")) || partes.includes("..")) {
    throw new AlvoForaDoProjeto(`a pasta-alvo precisa ser relativa e ficar dentro do projeto: ${alvo}`);
  }
  return partes.length ? partes.join("/") : ".";
}
