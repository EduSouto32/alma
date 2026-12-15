// Reads the start and the end of a session's .jsonl without loading the whole file (it goes past megabytes).
import { closeSync, fstatSync, openSync, readSync } from "node:fs";

const TIP_SIZE = 64 * 1024;

function readExcerpt(fd, position, size) {
  const buffer = Buffer.allocUnsafe(size);
  const bytesRead = readSync(fd, buffer, 0, size, position);
  return buffer.toString("utf8", 0, bytesRead);
}

/** @returns {{ inicio: string, fim: string }} */
export function readSessionTips(path) {
  const fd = openSync(path, "r");
  try {
    const size = fstatSync(fd).size;
    const inicio = readExcerpt(fd, 0, Math.min(TIP_SIZE, size));
    const endPosition = Math.max(0, size - TIP_SIZE);
    const fim = endPosition === 0 ? inicio : readExcerpt(fd, endPosition, size - endPosition);
    return { inicio, fim };
  } finally {
    closeSync(fd);
  }
}
