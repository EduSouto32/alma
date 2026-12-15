// Creates a real git repository in a temporary test folder, with one commit on the main branch.
import { mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { runGit } from "./runGit.mjs";

export async function createRepositoryForTest() {
  const tempRoot = await realpath(await mkdtemp(path.join(tmpdir(), "soul-agents-worktrees-")));
  const raiz = path.join(tempRoot, "repo");
  await mkdir(raiz);
  const git = (...args) => runGit(args, { cwd: raiz });
  await git("init", "-b", "main");
  await git("config", "user.name", "Teste");
  await git("config", "user.email", "teste@example.com");
  await git("config", "commit.gpgsign", "false");
  await git("config", "tag.gpgsign", "false");
  await writeFile(path.join(raiz, "a.txt"), "a\n");
  await git("add", ".");
  await git("commit", "-m", "initial");
  return {
    raiz,
    pastaTemporaria: path.join(tempRoot, "temp-falsa"),
    limpar: () => rm(tempRoot, { recursive: true, force: true, maxRetries: 3 }),
  };
}
