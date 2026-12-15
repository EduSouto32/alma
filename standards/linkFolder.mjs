// Links a folder to the soul-agents folder. On Windows it is a junction (does not ask for administrator); on Linux and Mac, a symbolic link.
import { lstatSync, readlinkSync, renameSync, symlinkSync, unlinkSync } from "node:fs";
import { resolve } from "node:path";

const samePath = (a, b) => resolve(a).toLowerCase() === resolve(b).toLowerCase();

/**
 * Ensures `link` points to `target`. A link that points somewhere else is redone; a real folder in the way is only
 * moved out when `moveFolderTo` says where to (what the person had is never deleted).
 * @returns {string | null} what was done, or null when it was already right
 */
export function linkFolder(link, target, moveFolderTo = null) {
  const info = lstatExists(link) ? lstatSync(link) : null;
  if (info?.isSymbolicLink()) {
    if (samePath(readlinkSync(link), target)) return null;
    unlinkSync(link);
  } else if (info) {
    if (moveFolderTo === null) return null;
    renameSync(link, moveFolderTo);
  }
  symlinkSync(target, link, "junction");
  return `${link} linked to ${target}`;
}

function lstatExists(path) {
  try {
    lstatSync(path);
    return true;
  } catch (error) {
    if (error.code === "ENOENT") return false;
    throw error;
  }
}
