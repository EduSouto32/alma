// Roda um plano de ponta a ponta: cria a branch de integração, roda as ondas na ordem, junta o que ficou pronto,
// e com tudo pronto roda o check completo na integração. A branch da base (a main do dono) nunca é tocada.
// Depois que o registro existe, a execução SEMPRE o fecha (situação, fim, motivo), qualquer que seja o erro.
import path from "node:path";
import { validarPlano } from "../plano/validarPlano.mjs";
import { criarBranchDeIntegracao } from "../worktrees/criarBranchDeIntegracao.mjs";
import { resolverBase } from "../worktrees/resolverBase.mjs";
import { criarEscritorDoRegistro } from "./escritorDoRegistro.mjs";
import { ErroDeExecucao } from "./erroDeExecucao.mjs";
import { executoresSemAdaptador } from "./executoresSemAdaptador.mjs";
import { criarFilaSerial } from "./filaSerial.mjs";
import { gerarIdDaExecucao } from "./gerarIdDaExecucao.mjs";
import { iasDaParteNoLimite } from "./iasDaParteNoLimite.mjs";
import { gravarPlano } from "./gravarPlano.mjs";
import { gravarRegistro } from "./gravarRegistro.mjs";
import { lerDecisaoDaCota } from "./lerDecisaoDaCota.mjs";
import { partesAdiadasPorDependencia } from "./partesAdiadasPorDependencia.mjs";
import { partesBloqueadasPorDependencia } from "./partesBloqueadasPorDependencia.mjs";
import { criarRegistroDaExecucao } from "./registroDaExecucao.mjs";
import { rodarOnda } from "./rodarOnda.mjs";
import { situacaoDaExecucao } from "./situacaoDaExecucao.mjs";
import { verificarIntegracao } from "./verificarIntegracao.mjs";

export const MOTIVO_DA_INTERRUPCAO = "interrompida por sinal";

/**
 * @param {{
 *   plano: import("../plano/validarPlano.mjs").Plano,
 *   raizDoRepo: string, pastaTemporaria: string, pastaDasExecucoes: string,
 *   adaptadores: Record<string, Function>,
 *   base?: string, seguirNoLimite?: boolean, sinal?: AbortSignal,
 *   lerCota?: () => Promise<string>, agora?: () => Date, gerarId?: (data: Date) => string, avisar?: (linha: string) => void,
 *   revisor?: Function, prazoDoRevisorEmMs?: number,
 *   gravar?: typeof gravarRegistro, maximoSimultaneo?: number, prazoDoAdaptadorEmMs?: number, prazoDoCheckEmMs?: number, rodarCheck?: Function
 * }} dados raizDoRepo e pastaTemporaria já com o caminho real (realpath)
 * @returns {Promise<{ id: string, pastaDaExecucao: string, branchDaIntegracao: string | null, situacao: string, codigo: number, motivo: string | null, notas: string[] }>}
 * @throws {ErroDeExecucao} plano inválido, parte sem adaptador ou base que não existe: antes de criar qualquer coisa (uso errado, código 2)
 * @throws {Error} o registro não pôde ser gravado nem fechado (código 1)
 */
export async function executarPlano({
  plano, raizDoRepo, pastaTemporaria, pastaDasExecucoes, adaptadores, base = "HEAD", seguirNoLimite = false, sinal,
  lerCota = lerDecisaoDaCota, agora = () => new Date(), gerarId = gerarIdDaExecucao, avisar = () => {},
  gravar, maximoSimultaneo, prazoDoAdaptadorEmMs, prazoDoCheckEmMs, rodarCheck, revisor, prazoDoRevisorEmMs,
}) {
  const validacao = validarPlano(plano);
  if (!validacao.valido) throw new ErroDeExecucao(`plano inválido: ${validacao.erros.join("; ")}`);
  const semAdaptador = executoresSemAdaptador(plano, Object.keys(adaptadores));
  if (semAdaptador.length > 0) throw new ErroDeExecucao(`o plano tem partes sem adaptador: ${semAdaptador.join("; ")}`);
  const paraRevisar = plano.partes.filter((parte) => parte.revisar === true).map((parte) => parte.id);
  if (paraRevisar.length > 0 && typeof revisor !== "function") {
    throw new ErroDeExecucao(`o plano tem partes com revisar: true (${paraRevisar.join(", ")}), mas nenhum revisor foi configurado`);
  }
  let shaDaBase;
  try {
    shaDaBase = await resolverBase({ raizDoRepo, base });
  } catch (erro) {
    throw new ErroDeExecucao(`base inválida: ${erro.message}`, { cause: erro });
  }

  const inicio = agora();
  const id = gerarId(inicio);
  const pastaDaExecucao = path.join(pastaDasExecucoes, id);
  await gravarPlano(pastaDaExecucao, plano);
  const escritor = criarEscritorDoRegistro({
    pasta: pastaDaExecucao,
    registro: criarRegistroDaExecucao({ id, plano, base: shaDaBase, seguirNoLimite, inicio }),
    agora,
    gravar,
  });
  await escritor.gravarAgora();

  const notas = [];
  const filaDoGit = criarFilaSerial();
  let branchDaIntegracao = null;
  let paradaPelaCota = false;
  let checkFinal = null;
  let erroDeInfra = null;
  try {
    ({ branch: branchDaIntegracao } = await criarBranchDeIntegracao({ raizDoRepo, execucao: id, base: shaDaBase }));
    await escritor.acrescentar({ integracao: { branch: branchDaIntegracao, base: shaDaBase } });
    avisar(`execução ${id}: integração em ${branchDaIntegracao}`);
    const contexto = {
      execucao: id, check: plano.check, raizDoRepo, branchDaIntegracao, pastaTemporaria, pastaDaExecucao,
      escritor, filaDoGit, adaptadores, avisar, notas, sinal, maximoSimultaneo, prazoDoAdaptadorEmMs, prazoDoCheckEmMs, rodarCheck,
      revisor, prazoDoRevisorEmMs,
    };
    paradaPelaCota = await rodarAsOndas({ plano, ondas: validacao.ondas, contexto, escritor, seguirNoLimite, lerCota, avisar });
    const todasProntas = escritor.registro().partes.every((parte) => parte.estado === "pronta");
    if (!paradaPelaCota && todasProntas && !sinal?.aborted) {
      checkFinal = await verificarIntegracao({
        raizDoRepo, execucao: id, branchDaIntegracao, pastaTemporaria, pastaDaExecucao, check: plano.check,
        idsDasPartes: plano.partes.map((parte) => parte.id), filaDoGit, prazoEmMs: prazoDoCheckEmMs, rodarCheck, sinal,
      });
      if (checkFinal.nota) notas.push(`check final: ${checkFinal.nota}`);
    }
  } catch (erro) {
    erroDeInfra = erro;
    avisar(`erro de infraestrutura: ${erro.message}`);
  }
  return fecharExecucao({
    id, pastaDaExecucao, branchDaIntegracao, shaDaBase, escritor, raizDoRepo, paradaPelaCota, checkFinal, erroDeInfra, notas,
    interrompida: sinal?.aborted === true, agora,
  });
}

/**
 * Antes de cada onda, as partes cuja IA está no limite (e as que dependem de parte pendente) não rodam e ficam pendentes;
 * as outras seguem. Falha ou bloqueio na dependência vence a espera: a parte fica bloqueada.
 * @returns {Promise<boolean>} true se alguma parte ficou pendente pela cota
 */
async function rodarAsOndas({ plano, ondas, contexto, escritor, seguirNoLimite, lerCota, avisar }) {
  const partesPorId = new Map(plano.partes.map((parte) => [parte.id, parte]));
  let paradaPelaCota = false;
  for (const [indice, onda] of ondas.entries()) {
    if (contexto.sinal?.aborted) return paradaPelaCota;
    const estados = new Map(escritor.registro().partes.map((parte) => [parte.id, parte.estado]));
    const bloqueadas = partesBloqueadasPorDependencia(onda, plano.partes, estados);
    for (const { id, motivo } of bloqueadas) {
      await escritor.mudarParte(id, "bloqueada", { resumo: motivo });
      avisar(`${id}: bloqueada (${motivo})`);
    }
    const idsBloqueados = new Set(bloqueadas.map((bloqueada) => bloqueada.id));
    const candidatas = onda.filter((parte) => !idsBloqueados.has(parte));
    const adiadas = partesAdiadasPorDependencia(candidatas, plano.partes, estados);
    const idsAdiados = new Set(adiadas.map((adiada) => adiada.id));
    const queDevemRodar = candidatas.filter((parte) => !idsAdiados.has(parte)).map((parte) => partesPorId.get(parte));
    let aRodar = queDevemRodar;
    const seguram = [];
    const esperas = adiadas.map(({ id, motivo }) => ({ id, motivo }));
    if (queDevemRodar.length > 0 && !seguirNoLimite) {
      const decisao = await lerCota();
      aRodar = [];
      for (const parte of queDevemRodar) {
        const ias = iasDaParteNoLimite(decisao, parte);
        if (ias.length === 0) aRodar.push(parte);
        else {
          const motivo = `${ias.join(" e ")} no limite da cota`;
          seguram.push(`${parte.id} (${motivo})`);
          esperas.push({ id: parte.id, motivo });
        }
      }
    }
    if (seguram.length > 0) {
      avisar(`onda ${indice + 1}: ficam pendentes pela cota: ${seguram.join(", ")} (use --seguir-no-limite para rodar assim mesmo)`);
    }
    if (adiadas.length > 0) avisar(`onda ${indice + 1}: esperam parte pendente pela cota: ${adiadas.map(({ id, motivo }) => `${id} (${motivo})`).join(", ")}`);
    for (const { id, motivo } of esperas) await escritor.anotarEspera(id, motivo);
    paradaPelaCota ||= esperas.length > 0;
    if (aRodar.length > 0) await rodarOnda({ partes: aRodar, contexto });
  }
  return paradaPelaCota;
}

/**
 * Parte que ficou "rodando" porque o desfecho não pôde ser gravado vira falhou; depois grava a situação final.
 * Se nem isso for possível, o erro sobe: não há mais onde registrar.
 */
async function fecharExecucao({
  id, pastaDaExecucao, branchDaIntegracao, shaDaBase, escritor, raizDoRepo, paradaPelaCota, checkFinal, erroDeInfra, notas, interrompida, agora,
}) {
  try {
    for (const parte of escritor.registro().partes.filter((item) => item.estado === "rodando")) {
      await escritor.mudarParte(parte.id, "falhou", {
        resumo: interrompida && !erroDeInfra ? "interrompida" : "erro de infraestrutura: o desfecho da parte não pôde ser gravado",
      });
    }
    const { situacao, codigo } = situacaoDaExecucao({
      paradaPelaCota, interrompida, erroDeInfra: erroDeInfra !== null,
      estados: escritor.registro().partes.map((parte) => parte.estado), checkFinal,
    });
    const motivo = erroDeInfra ? `erro de infraestrutura: ${erroDeInfra.message}` : interrompida ? MOTIVO_DA_INTERRUPCAO : null;
    const sha = await shaDaIntegracao(raizDoRepo, branchDaIntegracao);
    await escritor.acrescentar({
      integracao: branchDaIntegracao && { branch: branchDaIntegracao, base: shaDaBase, sha },
      situacao, motivo, checkFinal, notas, fim: agora().toISOString(),
    });
    return { id, pastaDaExecucao, branchDaIntegracao, situacao, codigo, motivo, notas };
  } catch (erro) {
    throw new Error(`não deu para fechar o registro da execução ${id}: ${erro.message}`, { cause: erro });
  }
}

/** O sha só enfeita o registro: se não der para ler, fica null em vez de impedir o fechamento. */
async function shaDaIntegracao(raizDoRepo, branch) {
  if (branch === null) return null;
  try {
    return await resolverBase({ raizDoRepo, base: branch });
  } catch {
    return null;
  }
}
