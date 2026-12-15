// Monta os adaptadores que um plano precisa: o Gemini pelo agy, o implementer e o tester pelo Claude, o reviewer,
// e a reserva de cada papel (o OpenCode ou o implementer). O principal é obrigatório; a reserva é opcional.
// Só prepara o que o plano usa: um plano só de leitura no Gemini não exige CLAUDE.md nem agente do Claude válido.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { runOnAgy } from "./adapters/agy/runOnAgy.mjs";
import { createClaudeAdapter } from "./adapters/claude/createClaudeAdapter.mjs";
import { createClaudeReviewer } from "./adapters/claude/createClaudeReviewer.mjs";
import { ClaudeInvalidCheckError } from "./adapters/claude/claudeErrors.mjs";
import { OpencodeNotFoundError } from "./adapters/opencode/opencodeErrors.mjs";
import { findOpencode } from "./adapters/opencode/findOpencode.mjs";
import { runOnOpencode } from "./adapters/opencode/runOnOpencode.mjs";
import { readAgent } from "./agents/readAgent.mjs";
import { AdapterBuildError } from "./adapterBuildError.mjs";
import { ROLES } from "./plan/roles.mjs";
import { prepareClaudeStandard } from "./prepareClaudeStandard.mjs";

const PASTA_DA_ALMA = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const EXECUTORES_DO_CLAUDE = Object.freeze(["implementer", "tester"]);
const SEM_LIMPEZA = async () => {};

async function carregarAgente(pastaDosAgentes, nome) {
  const resultado = await readAgent(path.join(pastaDosAgentes, `${nome}.md`));
  if (!resultado.valido) throw new AdapterBuildError(`agente "${nome}" inválido:\n${resultado.erros.map((e) => `- ${e}`).join("\n")}`);
  return resultado.agente;
}

const avisoDeReservaAusente = (executor, erro) => `reserva ${executor} indisponível: ${erro.message}`;

/** Só o que o dono corrige na máquina ou no plano deixa a reserva de fora; o resto sobe. */
function avisoDaFalhaDaReserva(executor, erro) {
  if (erro instanceof AdapterBuildError || erro instanceof ClaudeInvalidCheckError) return avisoDeReservaAusente(executor, erro);
  throw erro;
}

/**
 * @param {{
 *   plano: { check: string, partes: { papel: string, revisar?: boolean }[] },
 *   pastaDaAlma?: string, pastaTemporaria?: string, localizar?: typeof findOpencode
 * }} entrada
 * @returns {Promise<{ adaptadores: Record<string, Function>, reviewer: Function | undefined, avisos: string[], limpar: () => Promise<void> }>}
 *   avisos diz por que cada reserva ficou fora; limpar remove a pasta temporária do padrão, chame no fim da execução
 * @throws {AdapterBuildError} se um executor principal ou o reviewer não pode ser montado
 */
export async function buildAdapters({ plano, pastaDaAlma = PASTA_DA_ALMA, pastaTemporaria, localizar = findOpencode }) {
  const papeis = plano.partes.map((parte) => ROLES[parte.papel]);
  const principais = new Set(papeis.map((papel) => papel.executor));
  const reservas = new Set(papeis.map((papel) => papel.reserva).filter((reserva) => reserva !== null && !principais.has(reserva)));
  const comRevisao = plano.partes.some((parte) => parte.revisar === true);
  const adaptadores = principais.has("gemini") ? { gemini: runOnAgy } : {};
  const avisos = [];
  if (reservas.has("opencode")) {
    if (localizar()) adaptadores.opencode = runOnOpencode;
    else avisos.push(avisoDeReservaAusente("opencode", new OpencodeNotFoundError()));
  }
  const semClaude = { adaptadores, reviewer: undefined, avisos, limpar: SEM_LIMPEZA };

  const doClaude = EXECUTORES_DO_CLAUDE.filter((nome) => principais.has(nome));
  const obrigatorios = [...doClaude, ...(comRevisao ? ["reviewer"] : [])];
  const pastaDosAgentes = path.join(pastaDaAlma, "agents");
  const agentes = {};
  for (const nome of obrigatorios) agentes[nome] = await carregarAgente(pastaDosAgentes, nome);
  if (reservas.has("implementer")) {
    try {
      agentes.implementer = await carregarAgente(pastaDosAgentes, "implementer");
    } catch (erro) {
      avisos.push(avisoDaFalhaDaReserva("implementer", erro));
    }
  }
  if (Object.keys(agentes).length === 0) return semClaude;

  let padrao;
  try {
    padrao = await prepareClaudeStandard({ pastaDaAlma, pastaTemporaria });
  } catch (erro) {
    if (obrigatorios.length > 0) throw erro;
    avisos.push(avisoDaFalhaDaReserva("implementer", erro));
    return semClaude;
  }
  const criar = (nome) => createClaudeAdapter({ agente: agentes[nome], check: plano.check, caminhoDoPadrao: padrao.caminho });
  try {
    for (const nome of doClaude) adaptadores[nome] = criar(nome);
    if (reservas.has("implementer") && agentes.implementer) {
      try {
        adaptadores.implementer = criar("implementer");
      } catch (erro) {
        avisos.push(avisoDaFalhaDaReserva("implementer", erro));
      }
    }
    // Só a reserva pedia o padrão e ela não montou: ninguém mais vai ler a pasta temporária.
    if (obrigatorios.length === 0 && !adaptadores.implementer) {
      await padrao.remover();
      return semClaude;
    }
    const reviewer = comRevisao ? createClaudeReviewer({ agente: agentes.reviewer, caminhoDoPadrao: padrao.caminho }) : undefined;
    return { adaptadores, reviewer, avisos, limpar: padrao.remover };
  } catch (erro) {
    await padrao.remover();
    if (erro instanceof ClaudeInvalidCheckError) throw new AdapterBuildError(erro.message, { cause: erro });
    throw erro;
  }
}
