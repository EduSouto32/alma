// Lê a saída JSON de `agy usage --json` para as janelas do Gemini. Função pura.

const GRUPO_GEMINI = "Gemini Models";

/** @returns {number | null} */
function usadoDoBucket(buckets, id) {
  const bucket = buckets.find((item) => item && item.id === id);
  const fracao = bucket?.remaining_fraction;
  if (typeof fracao !== "number" || !Number.isFinite(fracao)) return null;
  return Math.round((1 - fracao) * 100) || 0;
}

/**
 * Extrai o uso percentual do Gemini (5h e semanal) da saída de `agy usage --json`.
 * Devolve `{ sessao, semana }` ou `null` se não der para ler.
 *
 * @param {string | null | undefined} texto
 * @returns {{ sessao: number | null, semana: number | null } | null}
 */
export function lerCotaDoAgy(texto) {
  if (typeof texto !== "string" || !texto.trim()) return null;

  let dados;
  try {
    dados = JSON.parse(texto);
  } catch {
    return null;
  }

  const grupos = dados?.command?.data?.groups;
  if (!Array.isArray(grupos)) return null;

  const grupo = grupos.find(
    (g) => g && g.name === GRUPO_GEMINI,
  );
  if (!grupo || !Array.isArray(grupo.buckets)) return null;

  const sessao = usadoDoBucket(grupo.buckets, "gemini-5h");
  const semana = usadoDoBucket(grupo.buckets, "gemini-weekly");
  if (sessao === null && semana === null) return null;

  return { sessao, semana };
}
