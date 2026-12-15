// The standard Claude receives in --append-system-prompt-file: the soulAgents CLAUDE.md with OWNER.md in place of the import
// (Claude, in restricted mode, does not resolve @OWNER.md). It lives in a system temporary folder created per execution, never in the repository.
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { withOwner } from "../standards/content.mjs";
import { AdapterBuildError } from "./adapterBuildError.mjs";

// On Windows an antivirus or indexer may hold the file for a moment: retry a few times before giving up.
const REMOVAL_OPTIONS = Object.freeze({ recursive: true, force: true, maxRetries: 5, retryDelay: 100 });

async function readIfExists(filePath) {
  try {
    return await readFile(filePath, "utf8");
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}

/**
 * @param {{ soulAgentsFolder: string, tempFolder?: string }} input
 * @returns {Promise<{ filePath: string, remove: () => Promise<void> }>}
 * @throws {AdapterBuildError} if the soulAgents CLAUDE.md does not exist
 */
export async function prepareClaudeStandard({ soulAgentsFolder, tempFolder = tmpdir() }) {
  const claudeMd = await readIfExists(path.join(soulAgentsFolder, "CLAUDE.md"));
  if (claudeMd === null) throw new AdapterBuildError(`CLAUDE.md not found in ${soulAgentsFolder}`);
  const owner = await readIfExists(path.join(soulAgentsFolder, "OWNER.md")); // outside Git: may not exist on this machine
  const dir = await mkdtemp(path.join(tempFolder, "soul-agents-standard-"));
  const filePath = path.join(dir, "standard.md");
  try {
    await writeFile(filePath, withOwner(claudeMd, owner));
  } catch (error) {
    await rm(dir, REMOVAL_OPTIONS);
    throw error;
  }
  return { filePath, remove: () => rm(dir, REMOVAL_OPTIONS) };
}
