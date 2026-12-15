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

/** @returns {{ session: number | null, week: number | null } | null} */
function readPair(sessionSeries, weeklySeries, now) {
  const session = readSeries(sessionSeries, now);
  const week = readSeries(weeklySeries, now);
  if (session === null && week === null) return null;
  return { session, week };
}

/**
 * Reads the Claude quota (of the requested account), the Gemini one and the summary of all the named Claude accounts.
 * Invalid JSON or a missing series becomes null, never an exception.
 *
 * @param {{ content: string | null | undefined, account: string, now: number }} input
 * @returns {{
 *   claude: { session: number | null, week: number | null } | null,
 *   gemini: { session: number | null, week: number | null } | null,
 *   claudeAccounts: Array<{ account: string, worst: number }>
 * }}
 */
export function readOrcaQuota({ content, account, now }) {
  const empty = { claude: null, gemini: null, claudeAccounts: [] };
  if (typeof content !== "string" || !content.trim()) return empty;

  let data;
  try {
    data = JSON.parse(content);
  } catch {
    return empty;
  }

  const series = data?.series;
  if (!series || typeof series !== "object" || Array.isArray(series)) return empty;

  const claude = account
    ? readPair(series[`local|claude|${account}|session`], series[`local|claude|${account}|weekly`], now)
    : null;

  const gemini = readPair(
    series["local|antigravity|default|gemini-5h"],
    series["local|antigravity|default|gemini-weekly"],
    now,
  );

  const accountNames = new Set();
  for (const key of Object.keys(series)) {
    const parts = key.split("|");
    if (parts.length !== 4 || parts[0] !== "local" || parts[1] !== "claude") continue;
    if (parts[3] !== "session" && parts[3] !== "weekly") continue;
    const name = parts[2];
    if (name && name !== "default") accountNames.add(name);
  }

  const claudeAccounts = [];
  for (const name of accountNames) {
    const pair = readPair(series[`local|claude|${name}|session`], series[`local|claude|${name}|weekly`], now);
    if (pair !== null) claudeAccounts.push({ account: name, worst: worstWindow(pair) });
  }
  claudeAccounts.sort((a, b) => a.worst - b.worst || a.account.localeCompare(b.account));

  return { claude, gemini, claudeAccounts };
}
