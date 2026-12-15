// Os desfechos que uma parte pode ter e os passos de fim de caminho que rodarUmaParte e revisarParte dividem.
import { ErroDeBranchForaDoRegistrado } from "../worktrees/erroDeBranchForaDoRegistrado.mjs";
import { juntarParteNaIntegracao } from "../worktrees/juntarParteNaIntegracao.mjs";
import { mensagemDaJuncaoDaParte } from "./mensagemDaJuncao.mjs";
import { removerSemPerder } from "./removerSemPerder.mjs";

/**
 * nota: o que o dono precisa saber do worktree que ficou (a lista do que sobrou), para a saída final.
 * sha: o commit registrado da parte, quando existe; o registro o guarda para a retomada.
 * motivo: só no desfecho "não juntada" (branch fora do sha registrado), para quem decide a mensagem; nunca vai para o registro.
 * @typedef {{ estado: "pronta" | "falhou" | "bloqueada" | "aguardando-revisao", resumo: string, log?: string, nota?: string, sha?: string, motivo?: string }} DesfechoDaParte
 */

export const RESUMO_DA_INTERRUPCAO = "interrompida";

export const comPendente = (resposta) => (resposta.pendente.trim() === "" ? resposta.resumo : `${resposta.resumo}\nPendente: ${resposta.pendente}`);

/** O assunto é curto e fixo; a tarefa vai no corpo. */
export const mensagemDoCommitDaParte = (parte) => `parte ${parte.id}\n\n${parte.tarefa.trim()}`;

/** Desfecho em que o worktree fica para inspeção. */
export function mantida(dados, resumo, estado) {
  return { estado, resumo, nota: `worktree mantido em ${dados.worktree.pasta} (parte ${dados.parte.id}: ${estado})` };
}

/** O erro vai junto: quase sempre é só o efeito do abort, mas pode ser uma falha real que coincidiu com ele. */
export function interrompida(dados, log, erro) {
  const resumo = erro ? `${RESUMO_DA_INTERRUPCAO} (${erro.name}: ${erro.message})` : RESUMO_DA_INTERRUPCAO;
  return { ...mantida(dados, resumo, "falhou"), log };
}

/** Worktree e branch ficam para a revisão (ou para o dono); a razão vai no resumo. */
export function aguardandoRevisao(dados, resumo, log, sha) {
  const { parte, worktree } = dados;
  return {
    estado: "aguardando-revisao",
    resumo: `${resumo}\nbranch ${worktree.branch} mantida para a revisão`,
    log,
    ...(sha && { sha }),
    nota: `worktree mantido em ${worktree.pasta} (parte ${parte.id}: aguardando a revisão, branch ${worktree.branch})`,
  };
}

/**
 * Junta o commit registrado (não a branch pelo nome) e tira o worktree. Se a branch andou depois do registro, nada é
 * juntado: parte com revisão fica aguardando-revisao, parte sem revisão falha, e o worktree fica nos dois casos.
 * Junção feita nunca vira falha: se a limpeza do worktree lançar depois dela, a parte é pronta com nota.
 */
export async function juntarEConcluir(dados, resumo, log, shaRegistrado) {
  try {
    await dados.filaDoGit(() =>
      juntarParteNaIntegracao({
        raizDoRepo: dados.raizDoRepo, branchDaIntegracao: dados.branchDaIntegracao, branchDaParte: dados.worktree.branch,
        shaDaParte: shaRegistrado, mensagem: mensagemDaJuncaoDaParte(dados.parte.id),
      }),
    );
  } catch (erro) {
    if (!(erro instanceof ErroDeBranchForaDoRegistrado)) throw erro;
    const comRazao = `${resumo}\nnão juntada: ${erro.message}`;
    const naoJuntada = dados.parte.revisar === true ? aguardandoRevisao(dados, comRazao, log, shaRegistrado) : { ...mantida(dados, comRazao, "falhou"), log, sha: shaRegistrado };
    return { ...naoJuntada, motivo: erro.message };
  }
  let nota;
  try {
    nota = await removerWorktreeDaParte(dados);
  } catch (erro) {
    nota = `a parte já está na integração, mas o worktree não saiu: ${erro.name}: ${erro.message} (${dados.worktree.pasta})`;
  }
  return { estado: "pronta", resumo: [resumo, nota].filter(Boolean).join("\n"), log, sha: shaRegistrado, ...(nota && { nota }) };
}

export function removerWorktreeDaParte(dados) {
  return dados.filaDoGit(() =>
    removerSemPerder({
      raizDoRepo: dados.raizDoRepo,
      execucao: dados.execucao,
      parte: dados.parte.id,
      pastaTemporaria: dados.pastaTemporaria,
      tentativa: dados.worktree.tentativa,
      base: dados.branchDaIntegracao,
    }),
  );
}
