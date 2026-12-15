// Merges a memory folder (one .md per fact + MEMORY.md) into another, without losing anything.
import { existsSync, mkdirSync, readFileSync, readdirSync } from "node:fs";
import { extname, join, relative } from "node:path";
import { writeFile } from "./writeFile.mjs";
import { withConflictLine, mergeIndex } from "./memoryIndex.mjs";

const INDEX = "MEMORY.md";

/**
 * Copies the content of `source` into `destination` (the source is not changed). Same name and same content: only one.
 * Same name and different content: both stay, the one that arrived with the suffix `.conflict-<n>` before the extension, and the
 * MEMORY.md of the destination gets a line for it. An entry that is neither a file nor a folder (a link) is not followed.
 * Every write goes to a temporary file and replaces the final one. Running again with the same source changes nothing.
 * @returns {{ changed: boolean, conflicts: string[], ignored: string[] }} paths created with a suffix and source paths not merged
 */
export function mergeMemoryFolder(source, destination) {
  const result = { changed: false, conflicts: [], ignored: [], pairs: [] };
  mergeInside(source, destination, destination, result);
  if (result.pairs.length > 0) recordConflicts(destination, result);
  const { pairs, ...publicResult } = result;
  return publicResult;
}

function mergeInside(source, destination, root, result) {
  mkdirSync(destination, { recursive: true });
  for (const entry of readdirSync(source, { withFileTypes: true })) {
    const fromSource = join(source, entry.name);
    const toDestination = join(destination, entry.name);
    if (entry.isDirectory()) mergeInside(fromSource, toDestination, root, result);
    else if (entry.isFile()) mergeFile(fromSource, toDestination, entry.name, root, result);
    else result.ignored.push(fromSource);
  }
}

function mergeFile(fromSource, toDestination, name, root, result) {
  const arrived = readFileSync(fromSource);
  if (!existsSync(toDestination)) {
    writeFile(toDestination, arrived);
    result.changed = true;
    return;
  }
  const current = readFileSync(toDestination);
  if (current.equals(arrived)) return;
  if (name === INDEX) {
    const merged = mergeIndex(current.toString("utf8"), arrived.toString("utf8"));
    if (merged !== current.toString("utf8")) {
      writeFile(toDestination, merged);
      result.changed = true;
    }
    return;
  }
  const extension = extname(name);
  const base = toDestination.slice(0, toDestination.length - extension.length);
  for (let n = 1; ; n++) {
    const candidate = `${base}.conflict-${n}${extension}`;
    if (!existsSync(candidate)) {
      writeFile(candidate, arrived);
      result.changed = true;
      result.conflicts.push(candidate);
      result.pairs.push({ original: toDestination, conflict: candidate, root });
      return;
    }
    if (readFileSync(candidate).equals(arrived)) return;
  }
}

/** A conflict only exists if the MEMORY.md of the folder (which is what the agent reads) also knows about it. */
function recordConflicts(destination, result) {
  const indexPath = join(destination, INDEX);
  let text = existsSync(indexPath) ? readFileSync(indexPath, "utf8") : "";
  for (const { original, conflict, root } of result.pairs) {
    text = withConflictLine(text, relativeTo(root, original), relativeTo(root, conflict));
  }
  writeFile(indexPath, text);
}

const relativeTo = (root, path) => relative(root, path).replaceAll("\\", "/");
