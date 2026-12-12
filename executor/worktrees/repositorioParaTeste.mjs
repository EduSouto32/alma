// Cria um repositório git real numa pasta temporária de teste, com um commit na branch main.
import { mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { executarGit } from "./executarGit.mjs";

export async function criarRepositorioParaTeste() {
  const tudo = await realpath(await mkdtemp(path.join(tmpdir(), "alma-worktrees-")));
  const raiz = path.join(tudo, "repo");
  await mkdir(raiz);
  const git = (...argumentos) => executarGit(argumentos, { cwd: raiz });
  await git("init", "-b", "main");
  await git("config", "user.name", "Teste");
  await git("config", "user.email", "teste@example.com");
  await git("config", "commit.gpgsign", "false");
  await git("config", "tag.gpgsign", "false");
  await writeFile(path.join(raiz, "a.txt"), "a\n");
  await git("add", ".");
  await git("commit", "-m", "inicial");
  return {
    raiz,
    pastaTemporaria: path.join(tudo, "temp-falsa"),
    limpar: () => rm(tudo, { recursive: true, force: true, maxRetries: 3 }),
  };
}
