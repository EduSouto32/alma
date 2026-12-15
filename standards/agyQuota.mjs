// Reads the JSON output of `agy usage --json` for the Gemini windows. Pure function.

const GEMINI_GROUP = "Gemini Models";

/** @returns {number | null} */
function usedFromBucket(buckets, id) {
  const bucket = buckets.find((item) => item && item.id === id);
  const fraction = bucket?.remaining_fraction;
  if (typeof fraction !== "number" || !Number.isFinite(fraction)) return null;
  return Math.round((1 - fraction) * 100) || 0;
}

/**
 * Extracts the Gemini percentage usage (5h and weekly) from the output of `agy usage --json`.
 * Returns `{ session, week }` or `null` if it cannot be read.
 *
 * @param {string | null | undefined} text
 * @returns {{ session: number | null, week: number | null } | null}
 */
export function readAgyQuota(text) {
  if (typeof text !== "string" || !text.trim()) return null;

  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }

  const groups = data?.command?.data?.groups;
  if (!Array.isArray(groups)) return null;

  const group = groups.find((g) => g && g.name === GEMINI_GROUP);
  if (!group || !Array.isArray(group.buckets)) return null;

  const session = usedFromBucket(group.buckets, "gemini-5h");
  const week = usedFromBucket(group.buckets, "gemini-weekly");
  if (session === null && week === null) return null;

  return { session, week };
}
