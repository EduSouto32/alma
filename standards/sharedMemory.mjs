// The memory of every agent on this machine lives in `<home>/memory/<repository>/`. Each Claude profile keeps its own
// in `<profile>/projects/<slug>/memory/`; here that folder becomes a junction to the shared folder (merged, without losing anything).
//
// The swap follows an order that leaves no gap for writes from outside: the folder leaves its place (it becomes the backup, frozen),
// the junction goes in, and only then is the backup merged into the shared folder. Every backup is only "merged" once it gets the mark;
// one that was left without it (the machine went down in the middle) is resumed on the next run.
import { existsSync, lstatSync, mkdirSync, readdirSync, readlinkSync, renameSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { repositoryKey, mainRepositoryOf } from "./repositoryKey.mjs";
import { slugCwd } from "./slugCwd.mjs";
import { writeFile } from "./writeFile.mjs";
import { linkFolder } from "./linkFolder.mjs";
import { mergeMemoryFolder } from "./mergeMemoryFolder.mjs";
import { backupName } from "./backupName.mjs";
import { pathSlug } from "./pathSlug.mjs";
import { acquireLock } from "./memoryLock.mjs";

const MERGED_MARK = ".merged-into-shared-memory";
// Versions before the rename to English wrote these names: still read, so no half-merged backup is left behind.
const BACKUP_PREFIXES = ["memory.before-soul-agents-", "memory.antes-da-alma-"];
const MERGED_MARKS = [MERGED_MARK, ".mesclada-na-memoria-comum"];

const lstatOrNothing = (path) => {
  try {
    return lstatSync(path);
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
};
const samePath = (a, b) => resolve(a).toLowerCase() === resolve(b).toLowerCase();

/**
 * @param {{ claudeFolders: string[], sharedMemory: string, now?: Date, link?: typeof linkFolder }} options
 * @returns {string[]} what was linked, merged or needs a warning, one sentence per item; empty when everything was already right
 */
export function syncMemory({ claudeFolders, sharedMemory, now = new Date(), link = linkFolder }) {
  const withProjects = claudeFolders.filter((folder) => existsSync(join(folder, "projects")));
  if (withProjects.length === 0) return [];
  mkdirSync(sharedMemory, { recursive: true });
  // Another session is already on it: it does the work, this one skips silently.
  const lock = acquireLock(join(sharedMemory, ".lock"), now);
  if (lock === null) return [];
  try {
    const context = { profiles: withProjects, main: null, sharedMemory, now, link, keys: new Map(), warned: new Set(), sentences: [] };
    for (const folder of withProjects) syncProfileFolder(context, folder);
    return context.sentences;
  } finally {
    lock.release();
  }
}

function syncProfileFolder(context, folder) {
  try {
    const projects = join(folder, "projects");
    for (const slug of readdirSync(projects, { withFileTypes: true }).filter((d) => d.isDirectory())) {
      const slugFolder = join(projects, slug.name);
      try {
        syncSlug(context, slugFolder, slug.name);
      } catch (error) {
        context.sentences.push(`Memory: failed in ${slugFolder}: ${error.message}`);
      }
    }
  } catch (error) {
    context.sentences.push(`Memory: failed in profile ${folder}: ${error.message}`);
  }
}

function syncSlug(context, slugFolder, slugName) {
  const memory = join(slugFolder, "memory");
  const info = lstatOrNothing(memory);
  const pending = backupsToMerge(slugFolder);
  if (info?.isSymbolicLink()) return checkJunction(context, memory, pending);
  if (info !== null && !info.isDirectory()) {
    context.sentences.push(`Memory: ${memory} is not a folder; left alone.`);
    return;
  }
  // Without memory/ (and without a backup to resume) there is nothing to link: Claude creates the folder and the next run merges it.
  if (info === null && pending.length === 0) return;

  const withContent = pending.length > 0 || (info !== null && readdirSync(memory).length > 0);
  const key = keyOfSlug(context, slugFolder, slugName);
  if (key === null) {
    if (withContent) warnOnce(context, slugName, `Memory: the memory of ${slugName} stayed out of the shared folder: its repository was not found (no cwd, path gone or outside git).`);
    return;
  }

  const destination = join(context.sharedMemory, key);
  mkdirSync(destination, { recursive: true });
  const toMerge = [...pending];
  let backupPath = null;
  if (info !== null) {
    backupPath = backupName(memory, context.now, existsSync);
    renameSync(memory, backupPath);
    toMerge.push(backupPath);
  }
  const done = context.link(memory, destination);
  if (!lstatOrNothing(memory)?.isSymbolicLink()) {
    throw new Error("the memory folder reappeared during the swap; the next run merges it");
  }
  context.sentences.push(`Memory: ${done ?? `${memory} linked to ${destination}`}${backupPath ? ` (the previous folder is in ${backupPath})` : ""}`);
  for (const backup of toMerge) mergeBackup(context, backup, destination);
}

/** A junction that already exists: it only points right if it points to a folder directly inside the shared memory. */
function checkJunction(context, memory, pending) {
  const target = readlinkSync(memory);
  if (!samePath(dirname(resolve(target)), context.sharedMemory)) {
    context.sentences.push(`Memory: ${memory} points to ${target}, outside ${context.sharedMemory}; left alone.`);
    return;
  }
  if (!existsSync(target)) mkdirSync(target, { recursive: true });
  for (const backup of pending) mergeBackup(context, backup, target);
}

function mergeBackup(context, backup, destination) {
  const { conflicts, ignored } = mergeMemoryFolder(backup, destination);
  for (const conflict of conflicts) {
    context.sentences.push(`Memory: file with the same name and different content coming from ${backup}; both stay, the arrival is in ${conflict}`);
  }
  for (const entry of ignored) {
    context.sentences.push(`Memory: ${entry} is neither a file nor a folder and was not merged; it stays in ${backup}.`);
  }
  writeFile(join(backup, MERGED_MARK), "");
}

/** The backups of this slug's memory folder whose merge has not finished yet (without the mark). */
function backupsToMerge(slugFolder) {
  return readdirSync(slugFolder, { withFileTypes: true })
    .filter((d) => d.isDirectory() && BACKUP_PREFIXES.some((prefix) => d.name.startsWith(prefix)))
    .map((d) => join(slugFolder, d.name))
    .filter((backup) => !MERGED_MARKS.some((mark) => existsSync(join(backup, mark))))
    .sort();
}

/** The key of the slug's project, or null when it cannot be known. Only a key found is cached: a null does not mask another profile. */
function keyOfSlug(context, slugFolder, slugName) {
  if (context.keys.has(slugName)) return context.keys.get(slugName);
  const cwd = slugCwd(slugFolder);
  const key = (cwd === null ? null : repositoryKey(cwd)) ?? keyOfKnownMain(context, slugName);
  if (key !== null) context.keys.set(slugName, key);
  return key;
}

/**
 * Claude keeps the memory in the slug of the main repository, but the sessions (and the transcripts) live in the slugs of the
 * worktrees. When the slug does not name its own repository, the map of mains that the transcripts of all profiles reveal applies.
 * The map is only built when some slug needs it.
 */
function keyOfKnownMain(context, slugName) {
  context.main ??= buildMainsMap(context);
  return context.main.get(slugName.toLowerCase()) ?? null;
}

/** main repository slug (in lowercase) -> key, from the cwd of every transcript. */
function buildMainsMap(context) {
  const map = new Map();
  for (const folder of context.profiles) {
    const projects = join(folder, "projects");
    if (!lstatOrNothing(projects)?.isDirectory()) continue; // the profile with a problem already becomes a warning in its own loop
    for (const slug of readdirSync(projects, { withFileTypes: true }).filter((d) => d.isDirectory())) {
      try {
        const cwd = slugCwd(join(projects, slug.name));
        const main = cwd === null ? null : mainRepositoryOf(cwd);
        if (main !== null) map.set(pathSlug(main.filePath).toLowerCase(), main.key);
      } catch (error) {
        context.sentences.push(`Memory: could not read the repository of ${slug.name}: ${error.message}`);
      }
    }
  }
  return map;
}

function warnOnce(context, slugName, phrase) {
  if (context.warned.has(slugName)) return;
  context.warned.add(slugName);
  context.sentences.push(phrase);
}
