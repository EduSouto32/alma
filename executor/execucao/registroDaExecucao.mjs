// Cria o registro inicial de uma execução a partir do plano e aplica transições de estado de forma pura.

import { validarPlano } from "../plano/validarPlano.mjs";
import { ErroDeExecucao } from "./erroDeExecucao.mjs";
import { transicionarEstado } from "./estadoDaParte.mjs";
import { FORMA_DO_ID } from "./formaDoIdDaExecucao.mjs";

export const ARQUIVO_DO_REGISTRO = "execucao.json";

/**
 * @typedef {import("./estadoDaParte.mjs").EstadoDaParte} EstadoDaParte
 * @typedef {import("../plano/validarPlano.mjs").Plano} Plano
 * @typedef {{
 *   estado: EstadoDaParte,
 *   inicio: string,
 *   fim: string | null,
 *   resumo: string | null,
 *   log: string | null,
 *   worktree: WorktreeDaParte | null,
 *   sha: string | null,
 *   executor: string | null,
 *   motivoDaTroca: string | null,
 * }} TentativaAnterior
 * @typedef {{ pasta: string, branch: string, base: string, tentativa: number }} WorktreeDaParte
 * @typedef {{
 *   id: string,
 *   papel: string,
 *   estado: EstadoDaParte,
 *   tentativas: number,
 *   inicio: string | null,
 *   fim: string | null,
 *   atualizadoEm: string | null,
 *   resumo: string | null,
 *   log: string | null,
 *   worktree: WorktreeDaParte | null,
 *   sha: string | null,
 *   executor: string | null,
 *   motivoDaTroca: string | null,
 *   historico: TentativaAnterior[],
 * }} RegistroDaParte
 * @typedef {{
 *   id: string,
 *   objetivo: string,
 *   check: string,
 *   base: string,
 *   seguirNoLimite: boolean,
 *   inicio: string,
 *   partes: RegistroDaParte[],
 * }} RegistroDaExecucao
 */

function textoPreenchido(valor) {
  return typeof valor === "string" && valor.trim() !== "";
}

/** @param {Date | string} valor  @param {string} campo */
function normalizarInstante(valor, campo) {
  if (valor instanceof Date) {
    if (Number.isNaN(valor.getTime())) throw new ErroDeExecucao(`${campo} inválido: data inválida`);
    return valor.toISOString();
  }
  if (textoPreenchido(valor)) {
    const data = new Date(valor);
    if (!Number.isNaN(data.getTime())) return data.toISOString();
  }
  throw new ErroDeExecucao(`${campo} inválido: informe um Date ou texto ISO válido (${JSON.stringify(valor)})`);
}

function clonarHistorico(historico) {
  return Array.isArray(historico) ? historico.map((entrada) => ({ ...entrada })) : [];
}

/**
 * Monta o registro inicial de uma execução a partir do plano, com todas as partes em "pendente".
 * @param {{ id: string, plano: Plano, base: string, seguirNoLimite?: boolean, inicio: Date | string }} entrada
 * @returns {RegistroDaExecucao}
 */
export function criarRegistroDaExecucao({ id, plano, base, seguirNoLimite = false, inicio }) {
  if (typeof id !== "string" || !FORMA_DO_ID.test(id)) {
    throw new ErroDeExecucao(`id inválido (${JSON.stringify(id)}): use minúsculas, dígitos e hífens`);
  }
  const validacaoDoPlano = validarPlano(plano);
  if (!validacaoDoPlano.valido) {
    throw new ErroDeExecucao(`plano inválido: ${validacaoDoPlano.erros.join("; ")}`);
  }
  if (!textoPreenchido(base)) {
    throw new ErroDeExecucao("base inválida: informe a branch, tag ou commit de base");
  }
  if (typeof seguirNoLimite !== "boolean") {
    throw new ErroDeExecucao(`seguirNoLimite inválido: esperado booleano, veio ${JSON.stringify(seguirNoLimite)}`);
  }

  const inicioNormalizado = normalizarInstante(inicio, "inicio");
  const partes = plano.partes.map((parte) => ({
    id: parte.id,
    papel: parte.papel,
    estado: "pendente",
    tentativas: 0,
    inicio: null,
    fim: null,
    atualizadoEm: null,
    resumo: null,
    log: null,
    worktree: null,
    sha: null,
    executor: null,
    motivoDaTroca: null,
    historico: [],
  }));

  return {
    id,
    objetivo: plano.objetivo,
    check: plano.check,
    base,
    seguirNoLimite,
    inicio: inicioNormalizado,
    partes,
  };
}

/**
 * Aplica uma mudança de estado de uma parte e devolve um registro novo, sem alterar o original.
 * @param {RegistroDaExecucao} registro
 * @param {{ parte: string, estado: EstadoDaParte, instante: Date | string, resumo?: string | null, log?: string | null, worktree?: WorktreeDaParte | null, sha?: string | null, executor?: string | null, motivoDaTroca?: string | null }} mudanca
 *   worktree e sha, quando omitidos, ficam como estavam; ao reiniciar a tentativa (rodando ou pendente) vão para o histórico e começam zerados.
 *   executor (quem rodou a tentativa) e motivoDaTroca (null se não houve troca) só entram quando a parte vai para "rodando" e
 *   acompanham a tentativa até o histórico.
 *   Registro antigo, sem esses campos, é lido como null.
 * @returns {RegistroDaExecucao}
 */
export function atualizarEstadoDaParte(registro, { parte, estado, instante, resumo, log, worktree, sha, executor, motivoDaTroca }) {
  if (typeof registro !== "object" || registro === null || !Array.isArray(registro.partes)) {
    throw new ErroDeExecucao("registro inválido: informe o registro da execução");
  }
  const indice = registro.partes.findIndex((item) => item.id === parte);
  if (indice === -1) {
    throw new ErroDeExecucao(`parte ${JSON.stringify(parte)} não existe na execução ${JSON.stringify(registro.id)}`);
  }

  const atual = registro.partes[indice];
  const proximoEstado = transicionarEstado(atual.estado, estado);
  const instanteNormalizado = normalizarInstante(instante, "instante");

  if (resumo !== undefined && resumo !== null && typeof resumo !== "string") {
    throw new ErroDeExecucao(`resumo inválido para parte ${JSON.stringify(parte)}: esperado texto ou null`);
  }
  if (log !== undefined && log !== null && !textoPreenchido(log)) {
    throw new ErroDeExecucao(`log inválido para parte ${JSON.stringify(parte)}: informe um caminho preenchido ou null`);
  }

  const historico = clonarHistorico(atual.historico);
  const entrandoEmRodando = proximoEstado === "rodando";
  const voltandoParaPendente = proximoEstado === "pendente";
  const reiniciandoTentativa = entrandoEmRodando || voltandoParaPendente;

  for (const [campo, valor] of Object.entries({ executor, motivoDaTroca })) {
    if (valor === undefined || valor === null) continue;
    if (!entrandoEmRodando) {
      throw new ErroDeExecucao(`${campo} inválido para parte ${JSON.stringify(parte)}: só entra quando a parte vai para "rodando"`);
    }
    if (!textoPreenchido(valor)) {
      throw new ErroDeExecucao(`${campo} inválido para parte ${JSON.stringify(parte)}: informe um texto preenchido ou null`);
    }
  }

  if (reiniciandoTentativa && atual.inicio !== null) {
    historico.push({
      estado: atual.estado,
      inicio: atual.inicio,
      fim: atual.fim,
      resumo: atual.resumo,
      log: atual.log,
      worktree: atual.worktree ?? null,
      sha: atual.sha ?? null,
      executor: atual.executor ?? null,
      motivoDaTroca: atual.motivoDaTroca ?? null,
    });
  }

  const tentativasAtuais = atual.tentativas ?? 0;
  const atualizada = {
    ...atual,
    estado: proximoEstado,
    tentativas: entrandoEmRodando ? tentativasAtuais + 1 : tentativasAtuais,
    inicio: entrandoEmRodando ? instanteNormalizado : voltandoParaPendente ? null : atual.inicio,
    fim: reiniciandoTentativa ? null : atual.inicio !== null ? instanteNormalizado : null,
    atualizadoEm: instanteNormalizado,
    resumo: reiniciandoTentativa ? (resumo ?? null) : (resumo !== undefined ? resumo : atual.resumo),
    log: reiniciandoTentativa ? (log ?? null) : (log !== undefined ? log : atual.log),
    worktree: reiniciandoTentativa ? (worktree ?? null) : (worktree !== undefined ? worktree : (atual.worktree ?? null)),
    sha: reiniciandoTentativa ? (sha ?? null) : (sha !== undefined ? sha : (atual.sha ?? null)),
    executor: reiniciandoTentativa ? (executor ?? null) : (atual.executor ?? null),
    motivoDaTroca: reiniciandoTentativa ? (motivoDaTroca ?? null) : (atual.motivoDaTroca ?? null),
    historico,
  };

  return {
    ...registro,
    partes: registro.partes.map((item, i) => (i === indice ? atualizada : { ...item, historico: clonarHistorico(item.historico) })),
  };
}

/**
 * Grava o motivo pelo qual uma parte continua pendente (cota, dependência adiada). Não é transição: o estado
 * fica "pendente", a tentativa não conta e o resumo é limpo quando a parte passa a rodar.
 * @param {RegistroDaExecucao} registro
 * @param {{ parte: string, motivo: string, instante: Date | string }} espera
 * @returns {RegistroDaExecucao}
 */
export function anotarEsperaDaParte(registro, { parte, motivo, instante }) {
  const indice = registro.partes.findIndex((item) => item.id === parte);
  if (indice === -1) {
    throw new ErroDeExecucao(`parte ${JSON.stringify(parte)} não existe na execução ${JSON.stringify(registro.id)}`);
  }
  if (registro.partes[indice].estado !== "pendente") {
    throw new ErroDeExecucao(`só parte pendente espera: a parte ${JSON.stringify(parte)} está ${JSON.stringify(registro.partes[indice].estado)}`);
  }
  if (!textoPreenchido(motivo)) throw new ErroDeExecucao(`motivo da espera inválido para a parte ${JSON.stringify(parte)}: informe um texto`);
  const atualizadoEm = normalizarInstante(instante, "instante");
  return {
    ...registro,
    partes: registro.partes.map((item, i) => (i === indice ? { ...item, resumo: motivo, atualizadoEm } : item)),
  };
}
