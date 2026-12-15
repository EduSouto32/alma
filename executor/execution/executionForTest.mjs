// Builders for the runPlan tests: a real repository with a check, and a fake agy that writes files.
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { runGit } from "../worktrees/runGit.mjs";
import { createRepositoryForTest } from "../worktrees/repositoryForTest.mjs";

/**
 * The test repository's check, driven by files in the folder: FALHA.txt makes it fail, F1.txt with F2.txt too (only together),
 * LENTA.txt makes it sleep 30 s and SUJA.txt makes it leave lixo.tmp (a new file, not ignored) in the worktree.
 */
export const CHECK_COMMAND = "node verificar.mjs";

export async function createRepositoryWithCheck() {
  const repo = await createRepositoryForTest();
  await writeFile(
    path.join(repo.raiz, "verificar.mjs"),
    [
      'import { existsSync, writeFileSync } from "node:fs";',
      'if (existsSync("LENTA.txt")) await new Promise((resolve) => setTimeout(resolve, 30000));',
      'if (existsSync("SUJA.txt")) writeFileSync("lixo.tmp", "x");',
      'process.exit(existsSync("FALHA.txt") || (existsSync("F1.txt") && existsSync("F2.txt")) ? 1 : 0);',
      "",
    ].join("\n"),
  );
  await runGit(["add", "."], { cwd: repo.raiz });
  await runGit(["commit", "-m", "check"], { cwd: repo.raiz });
  return { ...repo, executionsFolder: path.join(path.dirname(repo.raiz), "execucoes") };
}

/**
 * An adapter in place of agy. `script` says, by part id, what the part does: { arquivos, status, lanca, espera, semPedido, aoRodar }. With a signal, the wait ends when it aborts (throws).
 * Whoever is not in the script returns PRONTO without writing. It measures how many parts run at the same time.
 * @param {Record<string, { arquivos?: Record<string, string>, status?: string, lanca?: string, espera?: number }>} script
 */
export function createFakeAdapter(script = {}) {
  const estado = { chamadas: [], correcoes: [], simultaneas: 0, maximoSimultaneo: 0 };
  const adaptador = async (part, { pasta: folder, sinal: signal }) => {
    // with `correcao` (the review findings) the step is the `correcao` of the part's script
    const step = (part.correcao ? script[part.id]?.correcao : script[part.id]) ?? {};
    estado.chamadas.push(part.id);
    if (part.correcao) estado.correcoes.push(part.correcao);
    estado.simultaneas++;
    estado.maximoSimultaneo = Math.max(estado.maximoSimultaneo, estado.simultaneas);
    try {
      await wait(step.espera ?? 0, signal);
      await step.aoRodar?.(folder);
      if (step.lanca) throw new Error(step.lanca);
      for (const [file, content] of Object.entries(step.arquivos ?? {})) {
        await mkdir(path.dirname(path.join(folder, file)), { recursive: true });
        await writeFile(path.join(folder, file), content);
      }
      return { status: step.status ?? "PRONTO", resumo: `done ${part.id}`, pendente: "", unrequestedFiles: step.semPedido ?? [] };
    } finally {
      estado.simultaneas--;
    }
  };
  return { adaptador, estado };
}

/**
 * A reviewer in place of Claude's agy. `respostas` is the sequence of answers, one per call: an object, an Error (throws)
 * or a function (request, options) => answer. After the last one, repeats the last. Keeps the requests received.
 */
export function createFakeReviewer(respostas = []) {
  const chamadas = [];
  const reviewer = async (request, options) => {
    chamadas.push({ pedido: request, opcoes: options });
    const answer = respostas[Math.min(chamadas.length - 1, respostas.length - 1)] ?? veredito("NAO_PROVADO");
    if (answer instanceof Error) throw answer;
    return typeof answer === "function" ? answer(request, options) : answer;
  };
  return { reviewer, chamadas };
}

export const veredito = (name, achados = [], naoConferido = "") => ({ veredito: name, achados, naoConferido });

/** A gemini part that writes (role "mecanico"), with its folder. */
export function writerPart(id, changes = {}) {
  return { id, papel: "mecanico", tarefa: `Do ${id}.`, pronto: "Done.", arquivos: [`${id}/`], ...changes };
}

export function readerPart(id, changes = {}) {
  return { id, papel: "explorar", tarefa: `Where is ${id}?`, pronto: "The list.", ...changes };
}

export const testPlan = (partes) => ({ formato: 1, objetivo: "Test.", check: CHECK_COMMAND, partes });

function wait(ms, signal) {
  return new Promise((resolve, reject) => {
    const onAbort = () => { clearTimeout(timer); reject(new Error("aborted")); };
    const timer = setTimeout(() => { signal?.removeEventListener("abort", onAbort); resolve(); }, ms);
    if (signal?.aborted) onAbort();
    else signal?.addEventListener("abort", onAbort, { once: true });
  });
}
