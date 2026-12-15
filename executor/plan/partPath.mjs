// The paths a part declares (its files and starting points): shape and overlap. Pure functions.

import { looksLikeSecretFile } from "./secretFile.mjs";

/** Path relative to the repository root, with "/", no spaces at the ends and no "." or empty segments. */
export function normalizePath(filePath) {
  const segments = filePath.trim().replaceAll("\\", "/").split("/");
  const absolute = segments[0] === "";
  const clean = segments.filter((segment) => segment !== "" && segment !== ".");
  return (absolute ? "/" : "") + clean.join("/");
}

/**
 * Reason the path is not usable in a plan, or null if it is.
 * @param {unknown} filePath
 * @returns {string | null}
 */
export function invalidPathReason(filePath) {
  if (typeof filePath !== "string" || filePath.trim() === "") return "empty path";
  const normal = normalizePath(filePath);
  if (/^([a-zA-Z]:|\/|~)/.test(normal)) return "use a path relative to the repository root";
  if (normal === "") return "the whole root is not a part path";
  if (normal.split("/").includes("..")) return "path with '..' leaves the repository";
  if (looksLikeSecretFile(normal)) return "secret file does not belong in a plan";
  return null;
}

/**
 * Do the two paths touch the same file? A path covers everything below it, with or without a "/" at the end.
 * Compares without case: on Windows and Mac, "A.ts" and "a.ts" are the same file.
 */
export function pathsOverlap(a, b) {
  const x = normalizePath(a).toLowerCase();
  const y = normalizePath(b).toLowerCase();
  return x === y || x.startsWith(`${y}/`) || y.startsWith(`${x}/`);
}

/**
 * Does the item of `arquivos` cover the path? The item covers itself and everything below it, with or without a "/" at the end.
 * Same case-insensitive comparison as pathsOverlap. The root (".", "") covers nothing.
 */
export function pathCovers(item, filePath) {
  const base = normalizePath(item).toLowerCase();
  if (base === "") return false;
  const target = normalizePath(filePath).toLowerCase();
  return target === base || target.startsWith(`${base}/`);
}
