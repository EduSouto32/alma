// Grava num arquivo o diff entre dois commits da parte (sem cor, sem ext-diff e sem textconv) e o devolve. O arquivo é o log do passo.
import { writeFile } from "node:fs/promises";
import { runGit, LONG_TIMEOUT_MS } from "../worktrees/runGit.mjs";

export async function readPartDiff({ pasta, de, ate, arquivo }) {
  const diff = await runGit(["diff", "--no-color", "--no-ext-diff", "--no-textconv", de, ate], { cwd: pasta, prazoEmMs: LONG_TIMEOUT_MS });
  await writeFile(arquivo, diff);
  return diff;
}
