// Lê as leituras de cota gravadas pelo Orca (orca-usage-readings.json). Função pura.
import { piorJanela } from "./decidirPelaCota.mjs";

/**
 * Lê o último ponto de uma série do Orca. Se a janela já zerou (zeraEm <= agora), vale 0.
 * @param {unknown} serie
 * @param {number} agora epoch em segundos
 * @returns {number | null}
 */
function lerSerie(serie, agora) {
  if (!serie || typeof serie !== "object" || !Array.isArray(serie.points) || serie.points.length === 0) {
    return null;
  }
  const ultimo = serie.points[serie.points.length - 1];
  if (!Array.isArray(ultimo) || ultimo.length < 2) return null;

  const [, usado, zeraEm] = ultimo;
  if (typeof usado !== "number" || !Number.isFinite(usado)) return null;
  if (typeof zeraEm === "number" && Number.isFinite(zeraEm) && zeraEm <= agora) return 0;
  return usado;
}

/** @returns {{ sessao: number | null, semana: number | null } | null} */
function lerPar(serieSessao, serieSemana, agora) {
  const sessao = lerSerie(serieSessao, agora);
  const semana = lerSerie(serieSemana, agora);
  if (sessao === null && semana === null) return null;
  return { sessao, semana };
}

/**
 * Lê a cota do Claude (da conta pedida), do Gemini e o resumo de todas as contas nomeadas do Claude.
 * JSON inválido ou série ausente vira null, nunca exceção.
 *
 * @param {{ conteudo: string | null | undefined, conta: string, agora: number }} entrada
 * @returns {{
 *   claude: { sessao: number | null, semana: number | null } | null,
 *   gemini: { sessao: number | null, semana: number | null } | null,
 *   contasDoClaude: Array<{ conta: string, pior: number }>
 * }}
 */
export function lerCotaDoOrca({ conteudo, conta, agora }) {
  const vazio = { claude: null, gemini: null, contasDoClaude: [] };
  if (typeof conteudo !== "string" || !conteudo.trim()) return vazio;

  let dados;
  try {
    dados = JSON.parse(conteudo);
  } catch {
    return vazio;
  }

  const series = dados?.series;
  if (!series || typeof series !== "object" || Array.isArray(series)) return vazio;

  const claude = conta
    ? lerPar(series[`local|claude|${conta}|session`], series[`local|claude|${conta}|weekly`], agora)
    : null;

  const gemini = lerPar(
    series["local|antigravity|default|gemini-5h"],
    series["local|antigravity|default|gemini-weekly"],
    agora,
  );

  const nomesDeContas = new Set();
  for (const chave of Object.keys(series)) {
    const partes = chave.split("|");
    if (partes.length !== 4 || partes[0] !== "local" || partes[1] !== "claude") continue;
    if (partes[3] !== "session" && partes[3] !== "weekly") continue;
    const nome = partes[2];
    if (nome && nome !== "default") nomesDeContas.add(nome);
  }

  const contasDoClaude = [];
  for (const nome of nomesDeContas) {
    const par = lerPar(series[`local|claude|${nome}|session`], series[`local|claude|${nome}|weekly`], agora);
    if (par !== null) contasDoClaude.push({ conta: nome, pior: piorJanela(par) });
  }
  contasDoClaude.sort((a, b) => a.pior - b.pior || a.conta.localeCompare(b.conta));

  return { claude, gemini, contasDoClaude };
}
