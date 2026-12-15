// Test builders for the promotion: a real git repository with a finished execution (integration, record) and real hooks.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { executionsFolder } from "../execution/executionsFolder.mjs";
import { runGit } from "../worktrees/runGit.mjs";
import { createRepositoryForTest } from "../worktrees/repositoryForTest.mjs";

export const CHECK_GREEN = 'node -e "process.exit(0)"';
export const CHECK_RED = 'node -e "process.exit(1)"';
/** Passes only when the candidate has both files: the one the integration brought and the one the branch gained later. */
export const CHECK_BOTH_AGREE = `node -e "const f=require('fs');process.exit(f.existsSync('integration.txt')&&f.existsSync('after.txt')?0:1)"`;

/**
 * An owner's repository (branch main) with the execution `id` finished: the integration adds integration.txt from main.
 * `record` overrides fields of the record (status, check, finalCheck...).
 */
export async function createPromotionScenario({ id = "exec-1", integrationFiles = { "integration.txt": "do plan\n" }, record = {} } = {}) {
  const repo = await createRepositoryForTest();
  const git = (...args) => runGit(args, { cwd: repo.root });
  const base = (await git("rev-parse", "HEAD")).trim();
  const integrationBranch = `soul-agents/${id}/_integration`;
  await git("checkout", "-q", "-b", integrationBranch);
  await writeFiles(repo.root, integrationFiles);
  await git("add", ".");
  await git("commit", "-q", "-m", "integration");
  const sha = (await git("rev-parse", "HEAD")).trim();
  await git("checkout", "-q", "main");

  const executionsRoot = executionsFolder(repo.root);
  const executionFolder = path.join(executionsRoot, id);
  const full = {
    id,
    objective: "Deliver what the plan asks for.",
    check: CHECK_GREEN,
    base,
    ignoreLimit: false,
    start: "2026-01-01T00:00:00.000Z",
    parts: [{ id: "one", role: "mechanical", state: "done" }, { id: "other", role: "front", state: "done" }],
    status: "completed",
    integration: { branch: integrationBranch, base, sha },
    finalCheck: { green: true },
    ...record,
  };
  await mkdir(executionFolder, { recursive: true });
  await saveRecord(executionFolder, full);
  return {
    ...repo, id, git, base, integrationBranch, integrationSha: sha, executionsFolder: executionsRoot, executionFolder,
    data: (extra = {}) => ({ repoRoot: repo.root, tempFolder: repo.tempFolder, executionsFolder: executionsRoot, execution: id, branch: "main", ...extra }),
    readStoredRecord: async () => JSON.parse(await readFile(path.join(executionFolder, "execution.json"), "utf8")),
    commitOnMain: async (files, message = "the branch moved") => {
      await writeFiles(repo.root, files);
      await git("add", ".");
      await git("commit", "-q", "-m", message);
    },
    writeHook: (name, lines) => writeHook(repo.root, name, lines),
  };
}

async function writeFiles(root, files) {
  for (const [name, content] of Object.entries(files)) {
    await mkdir(path.dirname(path.join(root, name)), { recursive: true });
    await writeFile(path.join(root, name), content);
  }
}

export const saveRecord = (executionFolder, record) => writeFile(path.join(executionFolder, "execution.json"), `${JSON.stringify(record, null, 2)}\n`);

/** A real hook of the repository, in sh (git on Windows runs it too). */
async function writeHook(root, name, lines) {
  const hookPath = path.join(root, ".git", "hooks", name);
  await mkdir(path.dirname(hookPath), { recursive: true });
  await writeFile(hookPath, `#!/bin/sh\n${lines.join("\n")}\n`, { mode: 0o755 });
}
