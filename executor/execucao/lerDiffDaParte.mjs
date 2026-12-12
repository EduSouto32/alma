// Grava num arquivo o diff entre dois commits da parte (sem cor, sem ext-diff e sem textconv) e o devolve. O arquivo é o log do passo.
import { writeFile } from "node:fs/promises";
import { executarGit, PRAZO_LONGO_EM_MS } from "../worktrees/executarGit.mjs";

export async function lerDiffDaParte({ pasta, de, ate, arquivo }) {
  const diff = await executarGit(["diff", "--no-color", "--no-ext-diff", "--no-textconv", de, ate], { cwd: pasta, prazoEmMs: PRAZO_LONGO_EM_MS });
  await writeFile(arquivo, diff);
  return diff;
}
