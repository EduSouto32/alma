// Compares normalized folders (case-insensitive on Windows). Pure functions.
import path from "node:path";

function toComparable(filePath) {
  const absolute = path.resolve(filePath);
  return process.platform === "win32" ? absolute.toLowerCase() : absolute;
}

export function sameFolder(a, b) {
  return toComparable(a) === toComparable(b);
}

export function isInside(parent, child) {
  const relative = path.relative(toComparable(parent), toComparable(child));
  if (relative === "") return true;
  return relative !== ".." && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}
