// Claude keeps each project in `<profile>/projects/<slug>/`, and the slug loses the path (`:\/` becomes `-`).
// The real path is in the `cwd` field of the `.jsonl` transcripts in that folder.
import { closeSync, openSync, readSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const BYTES_READ = 256 * 1024;
const TRANSCRIPTS_SEEN = 5;

/** The `cwd` of the most recent transcripts of the slug, or null when none of them carries it. */
export function slugCwd(slugFolder) {
  const transcripts = readdirSync(slugFolder)
    .filter((name) => name.endsWith(".jsonl"))
    .map((name) => ({ path: join(slugFolder, name), when: statSync(join(slugFolder, name)).mtimeMs }))
    .sort((a, b) => b.when - a.when)
    .slice(0, TRANSCRIPTS_SEEN);
  for (const { path } of transcripts) {
    const cwd = cwdAtStartOf(path);
    if (cwd) return cwd;
  }
  return null;
}

function cwdAtStartOf(path) {
  const descriptor = openSync(path, "r");
  try {
    const buffer = Buffer.alloc(BYTES_READ);
    const read = readSync(descriptor, buffer, 0, BYTES_READ, 0);
    const lines = buffer.toString("utf8", 0, read).split("\n");
    // The last line may have been cut by the partial read.
    for (const line of lines.slice(0, -1)) {
      try {
        const { cwd } = JSON.parse(line);
        if (typeof cwd === "string" && cwd !== "") return cwd;
      } catch {
        // A line that is not JSON says nothing about the path: move on to the next one.
      }
    }
    return null;
  } finally {
    closeSync(descriptor);
  }
}
