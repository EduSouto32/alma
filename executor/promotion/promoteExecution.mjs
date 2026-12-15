// Leva a integração de uma execução concluída para a branch do dono, num commit só, com os hooks dele e o check.
// Tudo sob a trava da execução, que é tomada antes de ler o registro.
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { withLockedExecution } from "../execution/withLockedExecution.mjs";
import { executionLocation } from "../execution/executionLocation.mjs";
import { readRecord } from "../execution/readRecord.mjs";
import { GitError } from "../worktrees/gitError.mjs";
import { runGit } from "../worktrees/runGit.mjs";
import { appendToRecord } from "./appendToRecord.mjs";
import { filesChangedByHook } from "./filesChangedByHook.mjs";
import { promotionPaths } from "./promotionPaths.mjs";
import { commitInOwnerTree } from "./commitInOwnerTree.mjs";
import { checkOwnerTree, readTreeChanges } from "./checkOwnerTree.mjs";
import { PromotionFailure } from "./promotionFailure.mjs";
import { buildCandidate } from "./buildCandidate.mjs";
import { buildPromotionMessage } from "./buildPromotionMessage.mjs";
import { recordRejectionReason } from "./recordRejectionReason.mjs";
import { PromotionRejection } from "./promotionRejection.mjs";
import { verifyCandidate } from "./verifyCandidate.mjs";

async function pontaDaBranch(git, raizDoRepo, branch, papel) {
  try {
    return (await git(["rev-parse", "--verify", "--end-of-options", `refs/heads/${branch}^{commit}`], { cwd: raizDoRepo })).trim();
  } catch (erro) {
    if (!(erro instanceof GitError)) throw erro;
    throw new PromotionRejection(`a branch ${papel} ${branch} não existe`);
  }
}

async function gravarMensagem(arquivo, texto) {
  if (typeof texto !== "string" || texto.trim() === "") throw new PromotionRejection("a mensagem do commit está vazia");
  await mkdir(path.dirname(arquivo), { recursive: true });
  await writeFile(arquivo, texto.endsWith("\n") ? texto : `${texto}\n`);
}

/**
 * @param {{ raizDoRepo: string, pastaTemporaria: string, executionsFolder: string, execucao: string, branch: string,
 *           mensagem?: string, agora?: () => Date, avisar?: (linha: string) => void, prazoDoCheckEmMs?: number,
 *           prazoDoCommitEmMs?: number, sinal?: AbortSignal, runCheck?: Function, git?: typeof runGit }} dados
 * @returns {Promise<{ resultado: "promovida", sha: string, de: string, nota: string | null } | { resultado: "nada-a-promover" }>}
 * @throws {PromotionRejection} nada foi tocado (código 2)
 * @throws {import("../execution/executionError.mjs").ExecutionError} execução inexistente, registro inválido ou trava de outro processo (código 2)
 * @throws {PromotionFailure} check, hook ou infraestrutura (código 1)
 */
export async function promoteExecution({
  raizDoRepo, pastaTemporaria, executionsFolder, execucao, branch, mensagem, agora = () => new Date(), avisar = () => {},
  prazoDoCheckEmMs, prazoDoCommitEmMs, sinal, runCheck, runOwnerGit, git = runGit,
}) {
  const pastaDaExecucao = executionLocation(executionsFolder, execucao);
  return withLockedExecution(pastaDaExecucao, () => promoverSobATrava({
    raizDoRepo, pastaTemporaria, pastaDaExecucao, execucao, branch, mensagem, agora, avisar, prazoDoCheckEmMs, prazoDoCommitEmMs, sinal, runCheck, runOwnerGit, git,
  }), avisar);
}

async function promoverSobATrava({
  raizDoRepo, pastaTemporaria, pastaDaExecucao, execucao, branch, mensagem, agora, avisar, prazoDoCheckEmMs, prazoDoCommitEmMs, sinal, runCheck, runOwnerGit, git,
}) {
  const registro = await readRecord(pastaDaExecucao);
  const ponta = registro.integracao?.branch ? await pontaDaBranch(git, raizDoRepo, registro.integracao.branch, "de integração") : null;
  const recusa = recordRejectionReason(registro, ponta);
  if (recusa) throw new PromotionRejection(recusa);
  await pontaDaBranch(git, raizDoRepo, branch, "de destino");

  const head = await checkOwnerTree({ raizDoRepo, branch, git }).catch((erro) => {
    if (erro.porMudancasNaArvore && registro.promocaoEmAndamento) throw new PromotionRejection(`${erro.message}\n${avisoDePromocaoInterrompida(registro.promocaoEmAndamento)}`, { cause: erro });
    throw erro;
  });
  const { branch: branchDaIntegracao, sha: shaDaIntegracao } = registro.integracao;
  const { arvore, arvoreDoHead, arvoreDaIntegracao } = await buildCandidate({ raizDoRepo, branch, head, branchDaIntegracao, shaDaIntegracao, git });
  if (arvore === arvoreDoHead) {
    // Pode ser um commit da promoção que o registro não chegou a gravar: o registro passa a dizer que a branch tem o conteúdo.
    await appendToRecord(pastaDaExecucao, { promocao: { branch, de: head, sha: head, instante: agora().toISOString(), nota: "a branch já tinha este conteúdo" }, promocaoEmAndamento: null });
    return { resultado: "nada-a-promover" };
  }

  const caminhos = promotionPaths(pastaDaExecucao);
  await gravarMensagem(caminhos.mensagem, mensagem ?? buildPromotionMessage(registro));
  const notas = [];
  let commit;
  let marcou = false;
  try {
    if (arvore === arvoreDaIntegracao && registro.checkFinal?.verde === true) {
      avisar("o candidato é a árvore da integração, que o check final já provou");
    } else {
      avisar(`rodando o check sobre o candidato (a árvore de ${branch} difere da integração)`);
      const { nota } = await verifyCandidate({
        raizDoRepo, execucao, head, arvore, check: registro.check, pastaTemporaria, log: caminhos.check,
        idsDasPartes: registro.partes.map((parte) => parte.id), prazoEmMs: prazoDoCheckEmMs, sinal, runCheck, git,
      });
      if (nota) notas.push(nota);
    }
    commit = await commitInOwnerTree({
      raizDoRepo, branch, headConferido: head, arvore, arquivoDaMensagem: caminhos.mensagem, log: caminhos.commit,
      execucao, prazoEmMs: prazoDoCommitEmMs, sinal, git, runOwnerGit,
      aoComecar: async () => {
        await appendToRecord(pastaDaExecucao, { promocaoEmAndamento: { branch, de: head, instante: agora().toISOString() } });
        marcou = true;
      },
    });
  } catch (erro) {
    const arvoreLimpa = erro instanceof PromotionRejection || (erro instanceof PromotionFailure && !erro.arvoreSuja);
    if (erro instanceof PromotionFailure) await registrarFalha(pastaDaExecucao, { branch, erro, agora, soltarMarca: marcou && arvoreLimpa });
    else if (marcou && arvoreLimpa) await appendToRecord(pastaDaExecucao, { promocaoEmAndamento: null });
    throw erro;
  }

  const { sha, arvore: arvoreCommitada } = commit;
  const mudados = await filesChangedByHook({ raizDoRepo, arvoreDoCandidato: arvore, arvoreCommitada, git });
  if (mudados.length > 0) notas.push(`um hook mudou a árvore do commit; o check não cobriu: ${mudados.join(", ")}`);
  const soltas = await readTreeChanges(git, raizDoRepo);
  if (soltas.length > 0) notas.push(`o hook deixou mudanças fora do commit:\n${soltas.join("\n")}`);
  const nota = notas.length > 0 ? notas.join("; ") : null;
  try {
    await appendToRecord(pastaDaExecucao, { promocao: { branch, de: head, sha, instante: agora().toISOString(), nota }, promocaoEmAndamento: null });
  } catch (erro) {
    throw new PromotionFailure(`o commit ${sha} foi feito em ${branch}, mas o registro não pôde ser atualizado: ${erro.message}`, { cause: erro });
  }
  return { resultado: "promovida", sha, de: head, nota };
}

/** O motivo de uma interrupção é sempre "interrompida"; a mensagem inteira vai em `detalhe`. Se nem isso gravar, a mensagem original segue. */
async function registrarFalha(pastaDaExecucao, { branch, erro, agora, soltarMarca }) {
  const campos = {
    ultimaFalhaDePromocao: {
      branch, instante: agora().toISOString(), motivo: erro.interrompida ? "interrompida" : erro.message, detalhe: erro.message, stash: erro.stash,
    },
  };
  if (soltarMarca) campos.promocaoEmAndamento = null;
  try {
    await appendToRecord(pastaDaExecucao, campos);
  } catch (erroAoGravar) {
    erro.message += ` (e o registro não pôde ser atualizado: ${erroAoGravar.message})`;
  }
}

function avisoDePromocaoInterrompida({ de, instante }) {
  return `Essas mudanças podem ser de uma promoção interrompida (iniciada em ${instante} sobre ${de}). Nada foi desfeito. `
    + `Confira com git status e git diff HEAD; se forem dela, guarde-as com git stash push -u ou volte com git reset --hard ${de}; `
    + "se o git reclamar de .git/index.lock e nenhum git estiver rodando, apague esse arquivo.";
}
