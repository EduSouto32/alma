// Remove o worktree de uma parte sem perder trabalho: recusa mudança não commitada e commit que ficaria sem outra referência. Sem opção de forçar.
// Arquivos ignorados (.gitignore) não bloqueiam: são artefatos regeneráveis, como node_modules; a entrega da parte é commitada.
// Os ignorados que vão embora com o worktree são devolvidos, para o executor registrar.
import { realpath, rmdir } from "node:fs/promises";
import path from "node:path";
import { mesmaPasta } from "./compararPastas.mjs";
import { ErroDeWorktree } from "./erroDeWorktree.mjs";
import { executarGit, PRAZO_LONGO_EM_MS } from "./executarGit.mjs";
import { lerStatus } from "./lerStatus.mjs";
import { listarWorktreesDaAlma } from "./listarWorktreesDaAlma.mjs";
import { localDoWorktree } from "./localDoWorktree.mjs";
import { resolverBase } from "./resolverBase.mjs";

async function apagarPastaSeVazia(pasta) {
  try {
    await rmdir(pasta);
  } catch (erro) {
    if (erro.code !== "ENOTEMPTY" && erro.code !== "ENOENT") throw erro;
  }
}

/** O caminho real da pasta (resolve junction e nome 8.3); null quando ela não existe. */
async function pastaReal(pasta) {
  try {
    return await realpath(pasta);
  } catch (erro) {
    if (erro.code === "ENOENT") return null;
    throw erro;
  }
}

/** @returns {Promise<{ ignorados: string[] }>} os arquivos ignorados que foram apagados junto */
export async function removerWorktree({ raizDoRepo, execucao, parte, pastaTemporaria, tentativa, base, git = executarGit }) {
  const { pasta, branch } = localDoWorktree({ raizDoRepo, execucao, parte, pastaTemporaria, tentativa });
  const shaDaBase = await resolverBase({ raizDoRepo, base, git });

  const existentes = await listarWorktreesDaAlma({ raizDoRepo, git });
  const alvo = existentes.find((worktree) => worktree.branch === branch);
  if (!alvo) throw new ErroDeWorktree(`não há worktree da branch ${branch}`);
  const pastaDoAlvo = await pastaReal(alvo.pasta);
  if (pastaDoAlvo === null) throw new ErroDeWorktree(`a pasta ${alvo.pasta} não existe; rode \`git worktree prune\` à mão`);
  const pastaDoContrato = await pastaReal(pasta);
  if (pastaDoContrato === null || !mesmaPasta(pastaDoAlvo, pastaDoContrato)) {
    throw new ErroDeWorktree(`a branch ${branch} está no worktree ${alvo.pasta}, e não em ${pasta}; remova-o à mão`);
  }

  const saida = await git(["status", "--porcelain", "--ignored", "--untracked-files=all", "--ignore-submodules=none"], { cwd: alvo.pasta, prazoEmMs: PRAZO_LONGO_EM_MS });
  const { mudancas, ignorados } = lerStatus(saida);
  if (mudancas.length > 0) {
    throw new ErroDeWorktree(`o worktree ${alvo.pasta} tem mudança não commitada:\n${mudancas.join("\n")}`);
  }

  const shaDaBranch = (await git(["rev-parse", "--verify", "--end-of-options", `refs/heads/${branch}^{commit}`], { cwd: raizDoRepo })).trim();
  const aMais = Number((await git(["rev-list", "--count", `${shaDaBase}..${shaDaBranch}`], { cwd: raizDoRepo })).trim());
  if (aMais > 0) {
    throw new ErroDeWorktree(`a branch ${branch} tem ${aMais} commit(s) que não estão em ${base}`);
  }
  const contidoEm = (await git(["for-each-ref", "--contains", shaDaBranch, "--format=%(refname)", "refs/heads", "refs/tags", "refs/remotes"], { cwd: raizDoRepo }))
    .split(/\r?\n/)
    .filter((referencia) => referencia !== "" && referencia !== `refs/heads/${branch}`);
  if (contidoEm.length === 0) {
    throw new ErroDeWorktree(`o commit da branch ${branch} não está em nenhuma outra referência; apagar a branch o perderia`);
  }

  await git(["worktree", "remove", alvo.pasta], { cwd: raizDoRepo, prazoEmMs: PRAZO_LONGO_EM_MS });
  await git(["update-ref", "-d", `refs/heads/${branch}`, shaDaBranch], { cwd: raizDoRepo });
  await apagarPastaSeVazia(path.dirname(pasta));
  return { ignorados };
}
