// Depois de promover, tira os worktrees e as branches da execução. O conteúdo da integração já está na branch do dono;
// o que tem trabalho fora dela (mudança sem commit, commit de uma tentativa que falhou) fica, e volta como nota.
import { executarGit } from "../worktrees/executarGit.mjs";
import { listarWorktreesDaAlma } from "../worktrees/listarWorktreesDaAlma.mjs";
import { NOME_DA_INTEGRACAO } from "../worktrees/nomeDaBranchDeIntegracao.mjs";
import { PREFIXO_DA_BRANCH } from "../worktrees/prefixoDaBranch.mjs";
import { removerWorktree } from "../worktrees/removerWorktree.mjs";

const linhas = (texto) => texto.split(/\r?\n/).filter(Boolean);

/** A parte e a tentativa do nome da branch: `parte` ou `parte.<n>` (ver localDoWorktree). */
function parteDaBranch(nome) {
  const [parte, tentativa = "1"] = nome.split(".");
  return { parte, tentativa: Number(tentativa) };
}

async function apagarBranch({ raizDoRepo, branch, sha, git }) {
  await git(["update-ref", "-d", `refs/heads/${branch}`, sha], { cwd: raizDoRepo });
}

/**
 * Nunca lança: a promoção já foi feita, e o que não saiu é só aviso.
 * @param {{ raizDoRepo: string, pastaTemporaria: string, execucao: string, integracao: { branch: string, sha: string }, git?: typeof executarGit }} dados
 * @returns {Promise<string[]>} o que ficou e por quê, uma frase por item
 */
export async function limparExecucaoPromovida({ raizDoRepo, pastaTemporaria, execucao, integracao, git = executarGit }) {
  const prefixo = `${PREFIXO_DA_BRANCH}${execucao}/`;
  const sobras = [];
  const tentar = async (nome, passo) => {
    try {
      await passo();
    } catch (erro) {
      sobras.push(`${nome}: ${erro.message}`);
    }
  };

  await tentar("limpeza", async () => {
    const worktrees = (await listarWorktreesDaAlma({ raizDoRepo, git })).filter(({ branch }) => branch.startsWith(prefixo));
    for (const { branch, pasta } of worktrees) {
      if (branch === integracao.branch) {
        sobras.push(`${branch}: está aberta no worktree ${pasta}`);
        continue;
      }
      await tentar(branch, () => removerWorktree({ raizDoRepo, execucao, pastaTemporaria, ...parteDaBranch(branch.slice(prefixo.length)), base: integracao.branch, git }));
    }

    const comWorktree = new Set(worktrees.map(({ branch }) => branch));
    const contidas = linhas(await git(["for-each-ref", "--merged", integracao.sha, "--format=%(refname:lstrip=2) %(objectname)", `refs/heads/${prefixo}`], { cwd: raizDoRepo }));
    const todas = linhas(await git(["for-each-ref", "--format=%(refname:lstrip=2)", `refs/heads/${prefixo}`], { cwd: raizDoRepo }));
    for (const [branch, sha] of contidas.map((linha) => linha.split(" "))) {
      if (comWorktree.has(branch) || branch === `${prefixo}${NOME_DA_INTEGRACAO}`) continue;
      await tentar(branch, () => apagarBranch({ raizDoRepo, branch, sha, git }));
    }
    const nomesContidos = new Set(contidas.map((linha) => linha.split(" ")[0]));
    for (const branch of todas) {
      if (!comWorktree.has(branch) && !nomesContidos.has(branch)) sobras.push(`${branch}: tem commit que não está na integração`);
    }
    // Por último: a remoção das partes confere os commits delas contra a integração. O sha confere que ela não andou.
    if (!comWorktree.has(integracao.branch)) await tentar(integracao.branch, () => apagarBranch({ raizDoRepo, branch: integracao.branch, sha: integracao.sha, git }));
  });
  return sobras;
}
