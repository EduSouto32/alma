// Roda um plano de ponta a ponta: cria a branch de integração, roda as ondas na ordem, junta o que ficou pronto,
// e com tudo pronto roda o check completo na integração. A branch da base (a main do dono) nunca é tocada.
// A trava da execução fica com este processo do registro ao fim; o miolo comum com a retomada está em conduzirExecucao.
import path from "node:path";
import { validarPlano } from "../plano/validarPlano.mjs";
import { criarBranchDeIntegracao } from "../worktrees/criarBranchDeIntegracao.mjs";
import { resolverBase } from "../worktrees/resolverBase.mjs";
import { comExecucaoTravada } from "./comExecucaoTravada.mjs";
import { conduzirExecucao } from "./conduzirExecucao.mjs";
import { conferirAdaptadoresDoPlano } from "./conferirAdaptadoresDoPlano.mjs";
import { criarEscritorDoRegistro } from "./escritorDoRegistro.mjs";
import { ErroDeExecucao } from "./erroDeExecucao.mjs";
import { gerarIdDaExecucao } from "./gerarIdDaExecucao.mjs";
import { gravarPlano } from "./gravarPlano.mjs";
import { gravarRegistro } from "./gravarRegistro.mjs";
import { lerDecisaoDaCota } from "./lerDecisaoDaCota.mjs";
import { criarRegistroDaExecucao } from "./registroDaExecucao.mjs";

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
  conferirAdaptadoresDoPlano({ plano, adaptadores, revisor });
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
  return comExecucaoTravada(pastaDaExecucao, async () => {
    const escritor = criarEscritorDoRegistro({
      pasta: pastaDaExecucao,
      registro: criarRegistroDaExecucao({ id, plano, base: shaDaBase, seguirNoLimite, inicio }),
      agora,
      gravar,
    });
    await escritor.gravarAgora();
    return conduzirExecucao({
      id, plano, ondas: validacao.ondas, shaDaBase, raizDoRepo, pastaTemporaria, pastaDaExecucao, escritor, adaptadores, seguirNoLimite, sinal,
      lerCota, agora, avisar,
      prepararIntegracao: async () => {
        const { branch } = await criarBranchDeIntegracao({ raizDoRepo, execucao: id, base: shaDaBase });
        await escritor.acrescentar({ integracao: { branch, base: shaDaBase } });
        avisar(`execução ${id}: integração em ${branch}`);
        return branch;
      },
      opcoes: { maximoSimultaneo, prazoDoAdaptadorEmMs, prazoDoCheckEmMs, rodarCheck, revisor, prazoDoRevisorEmMs },
    });
  }, avisar);
}
