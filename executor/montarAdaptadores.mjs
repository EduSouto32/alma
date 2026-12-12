// Monta os adaptadores que um plano precisa: o Gemini pelo agy, o implementador e o testador pelo Claude, e o revisor.
// Só prepara o que o plano usa: um plano só de Gemini não exige CLAUDE.md nem agente do Claude válido.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { rodarNoAgy } from "./adaptadores/agy/rodarNoAgy.mjs";
import { criarAdaptadorDoClaude } from "./adaptadores/claude/criarAdaptadorDoClaude.mjs";
import { criarRevisorDoClaude } from "./adaptadores/claude/criarRevisorDoClaude.mjs";
import { ErroDeCheckInvalidoDoClaude } from "./adaptadores/claude/errosDoClaude.mjs";
import { lerAgente } from "./agentes/lerAgente.mjs";
import { ErroDeMontagemDosAdaptadores } from "./erroDeMontagemDosAdaptadores.mjs";
import { PAPEIS } from "./plano/papeis.mjs";
import { prepararPadraoDoClaude } from "./prepararPadraoDoClaude.mjs";

const PASTA_DA_ALMA = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const EXECUTORES_DO_CLAUDE = Object.freeze(["implementador", "testador"]);

async function carregarAgente(pastaDosAgentes, nome) {
  const resultado = await lerAgente(path.join(pastaDosAgentes, `${nome}.md`));
  if (!resultado.valido) throw new ErroDeMontagemDosAdaptadores(`agente "${nome}" inválido:\n${resultado.erros.map((e) => `- ${e}`).join("\n")}`);
  return resultado.agente;
}

/**
 * @param {{ plano: { check: string, partes: { papel: string, revisar?: boolean }[] }, pastaDaAlma?: string, pastaTemporaria?: string }} entrada
 * @returns {Promise<{ adaptadores: Record<string, Function>, revisor: Function | undefined, limpar: () => Promise<void> }>}
 *   limpar remove a pasta temporária do padrão; chame no fim da execução
 * @throws {ErroDeMontagemDosAdaptadores}
 */
export async function montarAdaptadores({ plano, pastaDaAlma = PASTA_DA_ALMA, pastaTemporaria }) {
  const executores = new Set(plano.partes.map((parte) => PAPEIS[parte.papel].executor));
  const doClaude = EXECUTORES_DO_CLAUDE.filter((nome) => executores.has(nome));
  const comRevisao = plano.partes.some((parte) => parte.revisar === true);
  const adaptadores = executores.has("gemini") ? { gemini: rodarNoAgy } : {};
  if (doClaude.length === 0 && !comRevisao) return { adaptadores, revisor: undefined, limpar: async () => {} };

  const pastaDosAgentes = path.join(pastaDaAlma, "agentes");
  const agentes = {};
  for (const nome of [...doClaude, ...(comRevisao ? ["revisor"] : [])]) agentes[nome] = await carregarAgente(pastaDosAgentes, nome);
  const padrao = await prepararPadraoDoClaude({ pastaDaAlma, pastaTemporaria });
  try {
    for (const nome of doClaude) {
      adaptadores[nome] = criarAdaptadorDoClaude({ agente: agentes[nome], check: plano.check, caminhoDoPadrao: padrao.caminho });
    }
  } catch (erro) {
    await padrao.remover();
    if (erro instanceof ErroDeCheckInvalidoDoClaude) throw new ErroDeMontagemDosAdaptadores(erro.message, { cause: erro });
    throw erro;
  }
  const revisor = comRevisao ? criarRevisorDoClaude({ agente: agentes.revisor, caminhoDoPadrao: padrao.caminho }) : undefined;
  return { adaptadores, revisor, limpar: padrao.remover };
}
