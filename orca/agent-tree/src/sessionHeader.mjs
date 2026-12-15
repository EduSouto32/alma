// Takes a session's directory and title from the start and the end of its .jsonl. Pure function.

const TITLE_LIMIT = 120;

function events(excerpt) {
  const list = [];
  for (const line of (excerpt ?? "").split(/\r?\n/)) {
    if (!line.trim()) continue;
    try {
      const event = JSON.parse(line);
      if (event && typeof event === "object") list.push(event);
    } catch {
      // The excerpts cut the first and the last line in the middle: they are ignored.
    }
  }
  return list;
}

const clean = (text) => text.replace(/\s+/g, " ").trim().slice(0, TITLE_LIMIT);

// The title Claude Code gives the conversation itself; a title renamed by the person takes precedence.
function lastValue(list, kind, field) {
  for (let i = list.length - 1; i >= 0; i--) {
    const value = list[i].type === kind ? list[i][field] : undefined;
    if (typeof value === "string" && value.trim()) return clean(value);
  }
  return "";
}

function savedTitle(list) {
  return lastValue(list, "custom-title", "customTitle") || lastValue(list, "ai-title", "aiTitle");
}

function userText(event) {
  const content = event.message?.content;
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content
    .filter((block) => block?.type === "text" && typeof block.text === "string")
    .map((block) => block.text)
    .join(" ");
}

// No saved title: the person's first message, without the markup Claude Code injects.
function firstMessage(list) {
  for (const event of list) {
    if (event.type !== "user" || event.isMeta) continue;
    const text = userText(event).trim();
    if (text && !text.startsWith("<")) return clean(text);
  }
  return "";
}

/**
 * @param {{ inicio?: string, fim?: string }} tips
 * @returns {{ cwd: string | null, titulo: string }}
 */
export function sessionHeader({ inicio, fim }) {
  const fromStart = events(inicio);
  const fromEnd = events(fim);
  const withCwd = fromStart.find((event) => typeof event.cwd === "string" && event.cwd.trim());
  return {
    cwd: withCwd ? withCwd.cwd : null,
    titulo: savedTitle(fromEnd) || savedTitle(fromStart) || firstMessage(fromStart),
  };
}
