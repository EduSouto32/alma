// O caminho de uma parte dentro da onda: adaptador → registro do trabalho → check → (revisão ou junção na integração).
// Nunca lança: todo desfecho, inclusive erro e interrupção, volta como estado e resumo para o registro.
import { PAPEIS } from "../plano/papeis.mjs";
import { conferirCheck, registrarTrabalho } from "./conferirParte.mjs";
import { comPendente, interrompida, juntarEConcluir, mantida, removerWorktreeDaParte } from "./desfechosDaParte.mjs";
import { revisarParte } from "./revisarParte.mjs";
import { rodarCheck as rodarCheckPadrao } from "./rodarCheck.mjs";

/**
 * @param {{
 *   parte: import("../plano/validarPlano.mjs").Parte, execucao: string, check: string,
 *   worktree: { pasta: string, branch: string, base: string }, branchDaIntegracao: string,
 *   raizDoRepo: string, pastaTemporaria: string, logs: ReturnType<typeof import("./caminhosDosLogs.mjs").caminhosDosLogs>,
 *   adaptador: (parte: object, opcoes: { pasta: string, registro: string, prazoEmMs?: number, sinal?: AbortSignal }) => Promise<{ status: string, resumo: string, pendente: string, arquivosSemPedido: string[] }>,
 *   revisor?: Function, prazoDoRevisorEmMs?: number,
 *   filaDoGit: <T>(tarefa: () => Promise<T>) => Promise<T>, sinal?: AbortSignal,
 *   prazoDoAdaptadorEmMs?: number, prazoDoCheckEmMs?: number, rodarCheck?: typeof rodarCheckPadrao
 * }} dados
 * @returns {Promise<import("./desfechosDaParte.mjs").DesfechoDaParte>}
 */
export async function rodarUmaParte(dados) {
  const { parte, worktree, logs } = dados;
  try {
    const resposta = await dados.adaptador(parte, { pasta: worktree.pasta, registro: logs.agy, prazoEmMs: dados.prazoDoAdaptadorEmMs, sinal: dados.sinal });
    if (dados.sinal?.aborted) return interrompida(dados, logs.agy);
    if (resposta.status !== "PRONTO") {
      return { ...mantida(dados, `${resposta.status}: ${comPendente(resposta)}`, "bloqueada"), log: logs.agy };
    }
    if (resposta.arquivosSemPedido.length > 0) {
      return { ...mantida(dados, `a parte só lê e mexeu em: ${resposta.arquivosSemPedido.join(", ")}`, "falhou"), log: logs.agy };
    }
    return PAPEIS[parte.papel].escreve ? await concluirParteQueEscreve(dados, resposta) : await concluirParteQueLe(dados, resposta);
  } catch (erro) {
    if (dados.sinal?.aborted) return interrompida(dados, logs.agy, erro);
    return { ...mantida(dados, `${erro.name}: ${erro.message}`, "falhou"), log: logs.agy };
  }
}

async function concluirParteQueLe(dados, resposta) {
  const nota = await removerWorktreeDaParte(dados);
  return { estado: "pronta", resumo: [comPendente(resposta), nota].filter(Boolean).join("\n"), ...(nota && { nota }) };
}

async function concluirParteQueEscreve(dados, resposta) {
  const { parte, logs } = dados;
  const registrado = await registrarTrabalho(dados);
  const falhaDoCheck = await conferirCheck(dados, logs.check, registrado.sha);
  if (falhaDoCheck) return falhaDoCheck;
  const resumo = [comPendente(resposta), registrado.commitou ? null : "sem mudança nos arquivos"].filter(Boolean).join("\n");
  if (parte.revisar === true) return revisarParte(dados, { resumo, registrado });
  return juntarEConcluir(dados, resumo, logs.check, registrado.sha);
}
