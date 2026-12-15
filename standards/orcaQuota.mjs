// Reads the quota readings written by Orca (orca-usage-readings.json). Pure function.
import { worstWindow } from "./decideByQuota.mjs";

/**
 * Reads the last point of a series from Orca. If the window has already reset (resetsAt <= now), it counts as 0.
 * @param {unknown} series
 * @param {number} now epoch in seconds
 * @returns {number | null}
 */
function readSeries(series, now) {
  if (!series || typeof series !== "object" || !Array.isArray(series.points) || series.points.length === 0) {
    return null;
  }
  const last = series.points[series.points.length - 1];
  if (!Array.isArray(last) || last.length < 2) return null;

  const [, used, resetsAt] = last;
  if (typeof used !== "number" || !Number.isFinite(used)) return null;
  if (typeof resetsAt === "number" && Number.isFinite(resetsAt) && resetsAt <= now) return 0;
  return used;
}

/** @returns {{ sessao: number | null, semana: number | null } | null} */
function readPair(sessionSeries, weeklySeries, now) {
  const sessao = readSeries(sessionSeries, now);
  const semana = readSeries(weeklySeries, now);
  if (sessao === null && semana === null) return null;
  return { sessao, semana };
}

/**
 * Reads the Claude quota (of the requested account), the Gemini one and the summary of all the named Claude accounts.
 * Invalid JSON or a missing series becomes null, never an exception.
 *
 * @param {{ conteudo: string | null | undefined, conta: string, agora: number }} input
 * @returns {{
 *   claude: { sessao: number | null, semana: number | null } | null,
 *   gemini: { sessao: number | null, semana: number | null } | null,
 *   contasDoClaude: Array<{ conta: string, pior: number }>
 * }}
 */
export function readOrcaQuota({ conteudo, conta, agora }) {
  const empty = { claude: null, gemini: null, contasDoClaude: [] };
  if (typeof conteudo !== "string" || !conteudo.trim()) return empty;

  let data;
  try {
    data = JSON.parse(conteudo);
  } catch {
    return empty;
  }

  const series = data?.series;
  if (!series || typeof series !== "object" || Array.isArray(series)) return empty;

  const claude = conta
    ? readPair(series[`local|claude|${conta}|session`], series[`local|claude|${conta}|weekly`], agora)
    : null;

  const gemini = readPair(
    series["local|antigravity|default|gemini-5h"],
    series["local|antigravity|default|gemini-weekly"],
    agora,
  );

  const accountNames = new Set();
  for (const key of Object.keys(series)) {
    const parts = key.split("|");
    if (parts.length !== 4 || parts[0] !== "local" || parts[1] !== "claude") continue;
    if (parts[3] !== "session" && parts[3] !== "weekly") continue;
    const name = parts[2];
    if (name && name !== "default") accountNames.add(name);
  }

  const contasDoClaude = [];
  for (const name of accountNames) {
    const pair = readPair(series[`local|claude|${name}|session`], series[`local|claude|${name}|weekly`], agora);
    if (pair !== null) contasDoClaude.push({ conta: name, pior: worstWindow(pair) });
  }
  contasDoClaude.sort((a, b) => a.pior - b.pior || a.conta.localeCompare(b.conta));

  return { claude, gemini, contasDoClaude };
}
