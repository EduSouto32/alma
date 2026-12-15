// Test builders for the promotion: a real git repository with a finished execution (integration, record) and real hooks.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { executionsFolder } from "../execution/executionsFolder.mjs";
import { runGit } from "../worktrees/runGit.mjs";
import { createRepositoryForTest } from "../worktrees/repositoryForTest.mjs";

export const CHECK_GREEN = 'node -e "process.exit(0)"';
export const CHECK_RED = 'node -e "process.exit(1)"';
/** Passes only when the candidate has both files: the one the integration brought and the one the branch gained later. */
export const CHECK_BOTH_AGREE = `node -e "const f=require('fs');process.exit(f.existsSync('integracao.txt')&&f.existsSync('depois.txt')?0:1)"`;

/**
 * An owner's repository (branch main) with the execution `id` finished: the integration adds integracao.txt from main.
 * `registro` overrides fields of the record (situacao, check, checkFinal...).
 */
export async function createPromotionScenario({ id = "exec-1", arquivosDaIntegracao = { "integracao.txt": "do plano\n" }, registro = {} } = {}) {
  const repo = await createRepositoryForTest();
  const git = (...args) => runGit(args, { cwd: repo.raiz });
  const base = (await git("rev-parse", "HEAD")).trim();
  const branchDaIntegracao = `soul-agents/${id}/_integracao`;
  await git("checkout", "-q", "-b", branchDaIntegracao);
  await writeFiles(repo.raiz, arquivosDaIntegracao);
  await git("add", ".");
  await git("commit", "-q", "-m", "integration");
  const sha = (await git("rev-parse", "HEAD")).trim();
  await git("checkout", "-q", "main");

  const executionsRoot = executionsFolder(repo.raiz);
  const pastaDaExecucao = path.join(executionsRoot, id);
  const full = {
    id,
    objetivo: "Deliver what the plan asks for.",
    check: CHECK_GREEN,
    base,
    seguirNoLimite: false,
    inicio: "2026-01-01T00:00:00.000Z",
    partes: [{ id: "uma", papel: "mecanico", estado: "pronta" }, { id: "outra", papel: "front", estado: "pronta" }],
    situacao: "concluida",
    integracao: { branch: branchDaIntegracao, base, sha },
    checkFinal: { verde: true },
    ...registro,
  };
  await mkdir(pastaDaExecucao, { recursive: true });
  await saveRecord(pastaDaExecucao, full);
  return {
    ...repo, id, git, base, branchDaIntegracao, shaDaIntegracao: sha, executionsFolder: executionsRoot, pastaDaExecucao,
    dados: (extra = {}) => ({ raizDoRepo: repo.raiz, pastaTemporaria: repo.pastaTemporaria, executionsFolder: executionsRoot, execucao: id, branch: "main", ...extra }),
    lerRegistroGravado: async () => JSON.parse(await readFile(path.join(pastaDaExecucao, "execucao.json"), "utf8")),
    commitarNaMain: async (files, message = "the branch moved") => {
      await writeFiles(repo.raiz, files);
      await git("add", ".");
      await git("commit", "-q", "-m", message);
    },
    escreverHook: (name, lines) => writeHook(repo.raiz, name, lines),
  };
}

async function writeFiles(root, files) {
  for (const [name, content] of Object.entries(files)) {
    await mkdir(path.dirname(path.join(root, name)), { recursive: true });
    await writeFile(path.join(root, name), content);
  }
}

export const saveRecord = (pastaDaExecucao, record) => writeFile(path.join(pastaDaExecucao, "execucao.json"), `${JSON.stringify(record, null, 2)}\n`);

/** A real hook of the repository, in sh (git on Windows runs it too). */
async function writeHook(root, name, lines) {
  const hookPath = path.join(root, ".git", "hooks", name);
  await mkdir(path.dirname(hookPath), { recursive: true });
  await writeFile(hookPath, `#!/bin/sh\n${lines.join("\n")}\n`, { mode: 0o755 });
}
