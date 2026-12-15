// Junta a branch da parte na de integração sem checkout: merge-tree, commit-tree e update-ref com o valor antigo.
import { BranchOutsideRecordError } from "./branchOutsideRecordError.mjs";
import { WorktreeError } from "./worktreeError.mjs";
import { GitError } from "./gitError.mjs";
import { runGit } from "./runGit.mjs";
import { SOUL_AGENTS_IDENTITY } from "./soulAgentsIdentity.mjs";
import { mesclar } from "./merge.mjs";

export const RETRY_LIMIT = 16;
const ESPERA_MAXIMA_EM_MS = 40;

/** Espera curta e aleatória (cresce com a tentativa, com teto) para as junções concorrentes não se baterem de novo juntas. */
const esperarComJitter = (tentativa) => new Promise((resolve) => {
  setTimeout(resolve, Math.random() * Math.min(ESPERA_MAXIMA_EM_MS, 2 * tentativa));
});

async function lerBranch(git, raizDoRepo, branch, papel) {
  try {
    return (await git(["rev-parse", "--verify", "--end-of-options", `refs/heads/${branch}^{commit}`], { cwd: raizDoRepo })).trim();
  } catch (erro) {
    if (!(erro instanceof GitError)) throw erro;
    throw new WorktreeError(`a branch ${papel} ${branch} não existe`);
  }
}

async function jaEstaJunta(git, raizDoRepo, parte, integracao) {
  try {
    await git(["merge-base", "--is-ancestor", parte, integracao], { cwd: raizDoRepo });
    return true;
  } catch (erro) {
    if (erro instanceof GitError && erro.cause?.code === 1) return false;
    throw erro;
  }
}

/**
 * Com `shaDaParte`, junta exatamente esse commit (o que foi registrado e conferido) e recusa se a branch não estiver nele.
 * @param {{ raizDoRepo: string, branchDaIntegracao: string, branchDaParte: string, shaDaParte?: string, mensagem: string,
 *           limiteDeTentativas?: number, git?: typeof runGit, esperar?: (tentativa: number) => Promise<void> }} dados
 * @returns {Promise<{ juntou: false } | { juntou: true, sha: string }>}
 * @throws {MergeConflictError}
 * @throws {BranchOutsideRecordError}
 */
export async function mergePartIntoIntegration({ raizDoRepo, branchDaIntegracao, branchDaParte, shaDaParte, mensagem, limiteDeTentativas = RETRY_LIMIT, git = runGit, esperar = esperarComJitter }) {
  if (typeof mensagem !== "string" || mensagem.trim() === "") throw new WorktreeError("informe a mensagem da junção");
  let ultimoErro;
  for (let tentativa = 1; tentativa <= limiteDeTentativas; tentativa++) {
    const integracao = await lerBranch(git, raizDoRepo, branchDaIntegracao, "de integração");
    const naBranch = await lerBranch(git, raizDoRepo, branchDaParte, "da parte");
    if (shaDaParte !== undefined && naBranch !== shaDaParte) {
      throw new BranchOutsideRecordError({ branchDaParte, registrado: shaDaParte, atual: naBranch });
    }
    const parte = naBranch;
    if (await jaEstaJunta(git, raizDoRepo, parte, integracao)) return { juntou: false };

    const arvore = await mesclar(git, { raizDoRepo, integracao, parte, branchDaParte, branchDaIntegracao });
    const sha = (await git([...SOUL_AGENTS_IDENTITY, "commit-tree", arvore, "-p", integracao, "-p", parte, "-m", mensagem], { cwd: raizDoRepo })).trim();
    try {
      await git(["update-ref", "-m", mensagem, `refs/heads/${branchDaIntegracao}`, sha, integracao], { cwd: raizDoRepo });
      return { juntou: true, sha };
    } catch (erro) {
      if (!(erro instanceof GitError)) throw erro;
      // Só é disputa se a integração de fato andou (outra parte juntou antes); senão o erro é outro e sobe na hora.
      if ((await lerBranch(git, raizDoRepo, branchDaIntegracao, "de integração")) === integracao) throw erro;
      ultimoErro = erro;
      await esperar(tentativa);
    }
  }
  throw new GitError(`a integração ${branchDaIntegracao} não parou de mudar em ${limiteDeTentativas} tentativas`, { cause: ultimoErro });
}
