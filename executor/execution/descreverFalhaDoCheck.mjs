// A frase que o registro guarda quando o check não passou. Função pura.

/** @param {{ codigo: number | null, prazoEsgotado: boolean, abortado?: boolean }} resultado  @param {string} log  @param {number} prazoEmMs */
export function descreverFalhaDoCheck({ codigo, prazoEsgotado, abortado = false }, log, prazoEmMs) {
  const motivo = abortado
    ? "foi interrompido"
    : prazoEsgotado ? `passou do prazo de ${prazoEmMs} ms e foi encerrado` : `terminou com código ${codigo}`;
  return `o check ${motivo}; log em ${log}`;
}
