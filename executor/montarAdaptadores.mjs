// Monta os adaptadores que um plano precisa: o Gemini pelo agy, o implementador e o testador pelo Claude, o revisor,
// e a reserva de cada papel (o OpenCode ou o implementador). O principal é obrigatório; a reserva é opcional.
// Só prepara o que o plano usa: um plano só de leitura no Gemini não exige CLAUDE.md nem agente do Claude válido.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { rodarNoAgy } from "./adaptadores/agy/rodarNoAgy.mjs";
import { criarAdaptadorDoClaude } from "./adaptadores/claude/criarAdaptadorDoClaude.mjs";
import { criarRevisorDoClaude } from "./adaptadores/claude/criarRevisorDoClaude.mjs";
import { ErroDeCheckInvalidoDoClaude } from "./adaptadores/claude/errosDoClaude.mjs";
import { ErroDeOpencodeNaoEncontrado } from "./adaptadores/opencode/errosDoOpencode.mjs";
import { localizarOpencode } from "./adaptadores/opencode/localizarOpencode.mjs";
import { rodarNoOpencode } from "./adaptadores/opencode/rodarNoOpencode.mjs";
import { lerAgente } from "./agentes/lerAgente.mjs";
import { ErroDeMontagemDosAdaptadores } from "./erroDeMontagemDosAdaptadores.mjs";
import { PAPEIS } from "./plano/papeis.mjs";
import { prepararPadraoDoClaude } from "./prepararPadraoDoClaude.mjs";

const PASTA_DA_ALMA = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const EXECUTORES_DO_CLAUDE = Object.freeze(["implementador", "testador"]);
const SEM_LIMPEZA = async () => {};

async function carregarAgente(pastaDosAgentes, nome) {
  const resultado = await lerAgente(path.join(pastaDosAgentes, `${nome}.md`));
  if (!resultado.valido) throw new ErroDeMontagemDosAdaptadores(`agente "${nome}" inválido:\n${resultado.erros.map((e) => `- ${e}`).join("\n")}`);
  return resultado.agente;
}

const avisoDeReservaAusente = (executor, erro) => `reserva ${executor} indisponível: ${erro.message}`;

/** Só o que o dono corrige na máquina ou no plano deixa a reserva de fora; o resto sobe. */
function avisoDaFalhaDaReserva(executor, erro) {
  if (erro instanceof ErroDeMontagemDosAdaptadores || erro instanceof ErroDeCheckInvalidoDoClaude) return avisoDeReservaAusente(executor, erro);
  throw erro;
}

/**
 * @param {{
 *   plano: { check: string, partes: { papel: string, revisar?: boolean }[] },
 *   pastaDaAlma?: string, pastaTemporaria?: string, localizar?: typeof localizarOpencode
 * }} entrada
 * @returns {Promise<{ adaptadores: Record<string, Function>, revisor: Function | undefined, avisos: string[], limpar: () => Promise<void> }>}
 *   avisos diz por que cada reserva ficou fora; limpar remove a pasta temporária do padrão, chame no fim da execução
 * @throws {ErroDeMontagemDosAdaptadores} se um executor principal ou o revisor não pode ser montado
 */
export async function montarAdaptadores({ plano, pastaDaAlma = PASTA_DA_ALMA, pastaTemporaria, localizar = localizarOpencode }) {
  const papeis = plano.partes.map((parte) => PAPEIS[parte.papel]);
  const principais = new Set(papeis.map((papel) => papel.executor));
  const reservas = new Set(papeis.map((papel) => papel.reserva).filter((reserva) => reserva !== null && !principais.has(reserva)));
  const comRevisao = plano.partes.some((parte) => parte.revisar === true);
  const adaptadores = principais.has("gemini") ? { gemini: rodarNoAgy } : {};
  const avisos = [];
  if (reservas.has("opencode")) {
    if (localizar()) adaptadores.opencode = rodarNoOpencode;
    else avisos.push(avisoDeReservaAusente("opencode", new ErroDeOpencodeNaoEncontrado()));
  }
  const semClaude = { adaptadores, revisor: undefined, avisos, limpar: SEM_LIMPEZA };

  const doClaude = EXECUTORES_DO_CLAUDE.filter((nome) => principais.has(nome));
  const obrigatorios = [...doClaude, ...(comRevisao ? ["revisor"] : [])];
  const pastaDosAgentes = path.join(pastaDaAlma, "agentes");
  const agentes = {};
  for (const nome of obrigatorios) agentes[nome] = await carregarAgente(pastaDosAgentes, nome);
  if (reservas.has("implementador")) {
    try {
      agentes.implementador = await carregarAgente(pastaDosAgentes, "implementador");
    } catch (erro) {
      avisos.push(avisoDaFalhaDaReserva("implementador", erro));
    }
  }
  if (Object.keys(agentes).length === 0) return semClaude;

  let padrao;
  try {
    padrao = await prepararPadraoDoClaude({ pastaDaAlma, pastaTemporaria });
  } catch (erro) {
    if (obrigatorios.length > 0) throw erro;
    avisos.push(avisoDaFalhaDaReserva("implementador", erro));
    return semClaude;
  }
  const criar = (nome) => criarAdaptadorDoClaude({ agente: agentes[nome], check: plano.check, caminhoDoPadrao: padrao.caminho });
  try {
    for (const nome of doClaude) adaptadores[nome] = criar(nome);
    if (reservas.has("implementador") && agentes.implementador) {
      try {
        adaptadores.implementador = criar("implementador");
      } catch (erro) {
        avisos.push(avisoDaFalhaDaReserva("implementador", erro));
      }
    }
    // Só a reserva pedia o padrão e ela não montou: ninguém mais vai ler a pasta temporária.
    if (obrigatorios.length === 0 && !adaptadores.implementador) {
      await padrao.remover();
      return semClaude;
    }
    const revisor = comRevisao ? criarRevisorDoClaude({ agente: agentes.revisor, caminhoDoPadrao: padrao.caminho }) : undefined;
    return { adaptadores, revisor, avisos, limpar: padrao.remover };
  } catch (erro) {
    await padrao.remover();
    if (erro instanceof ErroDeCheckInvalidoDoClaude) throw new ErroDeMontagemDosAdaptadores(erro.message, { cause: erro });
    throw erro;
  }
}
