// Leva a integração de uma execução concluída para a branch do dono, num commit só, com os hooks dele e o check.
// Tudo sob a trava da execução, que é tomada antes de ler o registro.
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { comExecucaoTravada } from "../execucao/comExecucaoTravada.mjs";
import { localDaExecucao } from "../execucao/localDaExecucao.mjs";
import { lerRegistro } from "../execucao/lerRegistro.mjs";
import { ErroDoGit } from "../worktrees/erroDoGit.mjs";
import { executarGit } from "../worktrees/executarGit.mjs";
import { acrescentarAoRegistro } from "./acrescentarAoRegistro.mjs";
import { arquivosQueOHookMudou } from "./arquivosQueOHookMudou.mjs";
import { caminhosDaPromocao } from "./caminhosDaPromocao.mjs";
import { commitarNaArvoreDoDono } from "./commitarNaArvoreDoDono.mjs";
import { conferirArvoreDoDono, lerMudancasDaArvore } from "./conferirArvoreDoDono.mjs";
import { FalhaDaPromocao } from "./falhaDaPromocao.mjs";
import { limparExecucaoPromovida } from "./limparExecucaoPromovida.mjs";
import { montarCandidato } from "./montarCandidato.mjs";
import { montarMensagemDaPromocao } from "./montarMensagemDaPromocao.mjs";
import { motivoDaRecusaDoRegistro } from "./motivoDaRecusaDoRegistro.mjs";
import { RecusaDaPromocao } from "./recusaDaPromocao.mjs";
import { verificarCandidato } from "./verificarCandidato.mjs";

async function pontaDaBranch(git, raizDoRepo, branch, papel) {
  try {
    return (await git(["rev-parse", "--verify", "--end-of-options", `refs/heads/${branch}^{commit}`], { cwd: raizDoRepo })).trim();
  } catch (erro) {
    if (!(erro instanceof ErroDoGit)) throw erro;
    throw new RecusaDaPromocao(`a branch ${papel} ${branch} não existe`);
  }
}

async function gravarMensagem(arquivo, texto) {
  if (typeof texto !== "string" || texto.trim() === "") throw new RecusaDaPromocao("a mensagem do commit está vazia");
  await mkdir(path.dirname(arquivo), { recursive: true });
  await writeFile(arquivo, texto.endsWith("\n") ? texto : `${texto}\n`);
}

/**
 * @param {{ raizDoRepo: string, pastaTemporaria: string, pastaDasExecucoes: string, execucao: string, branch: string,
 *           mensagem?: string, agora?: () => Date, avisar?: (linha: string) => void, prazoDoCheckEmMs?: number,
 *           prazoDoCommitEmMs?: number, sinal?: AbortSignal, rodarCheck?: Function, git?: typeof executarGit }} dados
 * @returns {Promise<{ resultado: "promovida", sha: string, de: string, nota: string | null, sobras: string[] } | { resultado: "nada-a-promover", sobras: string[] }>}
 *   sobras: os worktrees e branches da execução que não saíram na limpeza, e por quê
 * @throws {RecusaDaPromocao} nada foi tocado (código 2)
 * @throws {import("../execucao/erroDeExecucao.mjs").ErroDeExecucao} execução inexistente, registro inválido ou trava de outro processo (código 2)
 * @throws {FalhaDaPromocao} check, hook ou infraestrutura (código 1)
 */
export async function promoverExecucao({
  raizDoRepo, pastaTemporaria, pastaDasExecucoes, execucao, branch, mensagem, agora = () => new Date(), avisar = () => {},
  prazoDoCheckEmMs, prazoDoCommitEmMs, sinal, rodarCheck, rodarGitDoDono, git = executarGit,
}) {
  const pastaDaExecucao = localDaExecucao(pastaDasExecucoes, execucao);
  return comExecucaoTravada(pastaDaExecucao, () => promoverSobATrava({
    raizDoRepo, pastaTemporaria, pastaDaExecucao, execucao, branch, mensagem, agora, avisar, prazoDoCheckEmMs, prazoDoCommitEmMs, sinal, rodarCheck, rodarGitDoDono, git,
  }), avisar);
}

async function promoverSobATrava({
  raizDoRepo, pastaTemporaria, pastaDaExecucao, execucao, branch, mensagem, agora, avisar, prazoDoCheckEmMs, prazoDoCommitEmMs, sinal, rodarCheck, rodarGitDoDono, git,
}) {
  const registro = await lerRegistro(pastaDaExecucao);
  // A já promovida não tem mais a branch de integração (a limpeza a apagou): a recusa abaixo vem do registro.
  const ponta = registro.integracao?.branch && !registro.promocao ? await pontaDaBranch(git, raizDoRepo, registro.integracao.branch, "de integração") : null;
  const recusa = motivoDaRecusaDoRegistro(registro, ponta);
  if (recusa) throw new RecusaDaPromocao(recusa);
  await pontaDaBranch(git, raizDoRepo, branch, "de destino");

  const head = await conferirArvoreDoDono({ raizDoRepo, branch, git }).catch((erro) => {
    if (erro.porMudancasNaArvore && registro.promocaoEmAndamento) throw new RecusaDaPromocao(`${erro.message}\n${avisoDePromocaoInterrompida(registro.promocaoEmAndamento)}`, { cause: erro });
    throw erro;
  });
  const { branch: branchDaIntegracao, sha: shaDaIntegracao } = registro.integracao;
  const limpar = () => limparExecucaoPromovida({ raizDoRepo, pastaTemporaria, execucao, integracao: registro.integracao, git });
  const { arvore, arvoreDoHead, arvoreDaIntegracao } = await montarCandidato({ raizDoRepo, branch, head, branchDaIntegracao, shaDaIntegracao, git });
  if (arvore === arvoreDoHead) {
    // Pode ser um commit da promoção que o registro não chegou a gravar: o registro passa a dizer que a branch tem o conteúdo.
    await acrescentarAoRegistro(pastaDaExecucao, { promocao: { branch, de: head, sha: head, instante: agora().toISOString(), nota: "a branch já tinha este conteúdo" }, promocaoEmAndamento: null });
    return { resultado: "nada-a-promover", sobras: await limpar() };
  }

  const caminhos = caminhosDaPromocao(pastaDaExecucao);
  await gravarMensagem(caminhos.mensagem, mensagem ?? montarMensagemDaPromocao(registro));
  const notas = [];
  let commit;
  let marcou = false;
  try {
    if (arvore === arvoreDaIntegracao && registro.checkFinal?.verde === true) {
      avisar("o candidato é a árvore da integração, que o check final já provou");
    } else {
      avisar(`rodando o check sobre o candidato (a árvore de ${branch} difere da integração)`);
      const { nota } = await verificarCandidato({
        raizDoRepo, execucao, head, arvore, check: registro.check, pastaTemporaria, log: caminhos.check,
        idsDasPartes: registro.partes.map((parte) => parte.id), prazoEmMs: prazoDoCheckEmMs, sinal, rodarCheck, git,
      });
      if (nota) notas.push(nota);
    }
    commit = await commitarNaArvoreDoDono({
      raizDoRepo, branch, headConferido: head, arvore, arquivoDaMensagem: caminhos.mensagem, log: caminhos.commit,
      execucao, prazoEmMs: prazoDoCommitEmMs, sinal, git, rodarGitDoDono,
      aoComecar: async () => {
        await acrescentarAoRegistro(pastaDaExecucao, { promocaoEmAndamento: { branch, de: head, instante: agora().toISOString() } });
        marcou = true;
      },
    });
  } catch (erro) {
    const arvoreLimpa = erro instanceof RecusaDaPromocao || (erro instanceof FalhaDaPromocao && !erro.arvoreSuja);
    if (erro instanceof FalhaDaPromocao) await registrarFalha(pastaDaExecucao, { branch, erro, agora, soltarMarca: marcou && arvoreLimpa });
    else if (marcou && arvoreLimpa) await acrescentarAoRegistro(pastaDaExecucao, { promocaoEmAndamento: null });
    throw erro;
  }

  const { sha, arvore: arvoreCommitada } = commit;
  const mudados = await arquivosQueOHookMudou({ raizDoRepo, arvoreDoCandidato: arvore, arvoreCommitada, git });
  if (mudados.length > 0) notas.push(`um hook mudou a árvore do commit; o check não cobriu: ${mudados.join(", ")}`);
  const soltas = await lerMudancasDaArvore(git, raizDoRepo);
  if (soltas.length > 0) notas.push(`o hook deixou mudanças fora do commit:\n${soltas.join("\n")}`);
  const nota = notas.length > 0 ? notas.join("; ") : null;
  try {
    await acrescentarAoRegistro(pastaDaExecucao, { promocao: { branch, de: head, sha, instante: agora().toISOString(), nota }, promocaoEmAndamento: null });
  } catch (erro) {
    throw new FalhaDaPromocao(`o commit ${sha} foi feito em ${branch}, mas o registro não pôde ser atualizado: ${erro.message}`, { cause: erro });
  }
  return { resultado: "promovida", sha, de: head, nota, sobras: await limpar() };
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
    await acrescentarAoRegistro(pastaDaExecucao, campos);
  } catch (erroAoGravar) {
    erro.message += ` (e o registro não pôde ser atualizado: ${erroAoGravar.message})`;
  }
}

function avisoDePromocaoInterrompida({ de, instante }) {
  return `Essas mudanças podem ser de uma promoção interrompida (iniciada em ${instante} sobre ${de}). Nada foi desfeito. `
    + `Confira com git status e git diff HEAD; se forem dela, guarde-as com git stash push -u ou volte com git reset --hard ${de}; `
    + "se o git reclamar de .git/index.lock e nenhum git estiver rodando, apague esse arquivo.";
}
