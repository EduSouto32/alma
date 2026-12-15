// Resume uma chamada de ferramenta em "ferramenta + alvo" curto, sem expor o conteúdo. Função pura.

const LIMITE_ALVO = 48;

function ultimoSegmento(caminho) {
  const partes = caminho.split(/[/\\]+/).filter(Boolean);
  return partes.length > 0 ? partes[partes.length - 1] : caminho;
}

function primeirasPalavras(comando, quantas) {
  return comando.trim().split(/\s+/).slice(0, quantas).join(" ");
}

function alvoDaEntrada(entrada) {
  if (!entrada || typeof entrada !== "object") return "";
  const texto = (nome) => (typeof entrada[nome] === "string" ? entrada[nome].trim() : "");

  const caminho = texto("file_path") || texto("path") || texto("notebook_path");
  if (caminho) return ultimoSegmento(caminho);
  if (texto("pattern")) return texto("pattern");
  // Só o começo do comando: o resto pode trazer valores que não devem aparecer na tela.
  if (texto("command")) return primeirasPalavras(texto("command"), 2);
  if (texto("description")) return texto("description");
  if (texto("url")) return texto("url").replace(/^https?:\/\//, "").split(/[/?#]/)[0];
  return "";
}

/**
 * @param {{ name?: unknown, input?: unknown }} bloco bloco `tool_use` da transcrição
 * @returns {{ ferramenta: string, alvo: string } | null}
 */
export function acaoDaFerramenta(bloco) {
  if (!bloco || typeof bloco.name !== "string" || !bloco.name) return null;
  return { ferramenta: bloco.name, alvo: alvoDaEntrada(bloco.input).slice(0, LIMITE_ALVO) };
}
