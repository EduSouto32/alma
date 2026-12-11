// Tira o diretório e o título de uma sessão do começo e do fim do seu .jsonl. Função pura.

const LIMITE_TITULO = 120;

function eventos(trecho) {
  const lista = [];
  for (const linha of (trecho ?? "").split(/\r?\n/)) {
    if (!linha.trim()) continue;
    try {
      const evento = JSON.parse(linha);
      if (evento && typeof evento === "object") lista.push(evento);
    } catch {
      // As pontas cortam a primeira e a última linha no meio: são ignoradas.
    }
  }
  return lista;
}

const limpar = (texto) => texto.replace(/\s+/g, " ").trim().slice(0, LIMITE_TITULO);

// O título que o próprio Claude Code dá à conversa; o renomeado pela pessoa vale mais.
function ultimoValor(lista, tipo, campo) {
  for (let i = lista.length - 1; i >= 0; i--) {
    const valor = lista[i].type === tipo ? lista[i][campo] : undefined;
    if (typeof valor === "string" && valor.trim()) return limpar(valor);
  }
  return "";
}

function tituloGravado(lista) {
  return ultimoValor(lista, "custom-title", "customTitle") || ultimoValor(lista, "ai-title", "aiTitle");
}

function textoDoUsuario(evento) {
  const conteudo = evento.message?.content;
  if (typeof conteudo === "string") return conteudo;
  if (!Array.isArray(conteudo)) return "";
  return conteudo
    .filter((bloco) => bloco?.type === "text" && typeof bloco.text === "string")
    .map((bloco) => bloco.text)
    .join(" ");
}

// Sem título gravado: a primeira mensagem da pessoa, sem as marcações que o Claude Code injeta.
function primeiraMensagem(lista) {
  for (const evento of lista) {
    if (evento.type !== "user" || evento.isMeta) continue;
    const texto = textoDoUsuario(evento).trim();
    if (texto && !texto.startsWith("<")) return limpar(texto);
  }
  return "";
}

/**
 * @param {{ inicio?: string, fim?: string }} pontas
 * @returns {{ cwd: string | null, titulo: string }}
 */
export function cabecalhoDaSessao({ inicio, fim }) {
  const doInicio = eventos(inicio);
  const doFim = eventos(fim);
  const comCwd = doInicio.find((evento) => typeof evento.cwd === "string" && evento.cwd.trim());
  return {
    cwd: comCwd ? comCwd.cwd : null,
    titulo: tituloGravado(doFim) || tituloGravado(doInicio) || primeiraMensagem(doInicio),
  };
}
