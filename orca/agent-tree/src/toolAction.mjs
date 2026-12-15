// Summarizes a tool call as a short "tool + target" without exposing its content. Pure function.

const LIMIT_TARGET = 48;

function lastSegment(path) {
  const parts = path.split(/[/\\]+/).filter(Boolean);
  return parts.length > 0 ? parts[parts.length - 1] : path;
}

function firstWords(command, count) {
  return command.trim().split(/\s+/).slice(0, count).join(" ");
}

function targetOfInput(input) {
  if (!input || typeof input !== "object") return "";
  const text = (name) => (typeof input[name] === "string" ? input[name].trim() : "");

  const path = text("file_path") || text("path") || text("notebook_path");
  if (path) return lastSegment(path);
  if (text("pattern")) return text("pattern");
  // Only the start of the command: the rest may carry values that must not appear on screen.
  if (text("command")) return firstWords(text("command"), 2);
  if (text("description")) return text("description");
  if (text("url")) return text("url").replace(/^https?:\/\//, "").split(/[/?#]/)[0];
  return "";
}

/**
 * @param {{ name?: unknown, input?: unknown }} block `tool_use` block from the transcript
 * @returns {{ ferramenta: string, alvo: string } | null}
 */
export function toolAction(block) {
  if (!block || typeof block.name !== "string" || !block.name) return null;
  return { ferramenta: block.name, alvo: targetOfInput(block.input).slice(0, LIMIT_TARGET) };
}
