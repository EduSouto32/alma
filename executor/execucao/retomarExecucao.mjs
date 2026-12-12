// Continua uma execução que parou (falha, bloqueio, cota, interrupção ou processo morto) com o plano que ela guardou.
// Trava a execução antes de ler o registro e só a solta no fim. Primeiro reconcilia o registro com o git (ver
// reconciliarComAIntegracao); depois falhou e bloqueada voltam a pendente, e só as pendentes rodam: prontas nunca rodam de novo.
import { criarBranchDeIntegracao } from "../worktrees/criarBranchDeIntegracao.mjs";
import { nomeDaBranchDeIntegracao } from "../worktrees/nomeDaBranchDeIntegracao.mjs";
import { branchLocalExiste } from "./branchLocalExiste.mjs";
import { comExecucaoTravada } from "./comExecucaoTravada.mjs";
import { conduzirExecucao } from "./conduzirExecucao.mjs";
import { conferirAdaptadoresDoPlano } from "./conferirAdaptadoresDoPlano.mjs";
import { ErroDeExecucao } from "./erroDeExecucao.mjs";
import { criarEscritorDoRegistro } from "./escritorDoRegistro.mjs";
import { lerDecisaoDaCota } from "./lerDecisaoDaCota.mjs";
import { lerJuncoesNaIntegracao } from "./lerJuncoesNaIntegracao.mjs";
import { lerPlanoGuardado } from "./lerPlanoGuardado.mjs";
import { lerRegistro } from "./lerRegistro.mjs";
import { localDaExecucao } from "./localDaExecucao.mjs";
import { planejarReconciliacao } from "./reconciliarComAIntegracao.mjs";
import { prepararRegistroParaRetomada } from "./prepararRegistroParaRetomada.mjs";

/**
 * @param {{
 *   id: string, refazer?: string[], seguirNoLimite?: boolean,
 *   raizDoRepo: string, pastaTemporaria: string, pastaDasExecucoes: string,
 *   montar: (plano: import("../plano/validarPlano.mjs").Plano) => Promise<{ adaptadores: Record<string, Function>, revisor?: Function }>,
 *   sinal?: AbortSignal, lerCota?: () => Promise<string>, agora?: () => Date, avisar?: (linha: string) => void,
 *   gravar?: Function, maximoSimultaneo?: number, prazoDoAdaptadorEmMs?: number, prazoDoCheckEmMs?: number, rodarCheck?: Function, prazoDoRevisorEmMs?: number
 * }} dados montar recebe o plano guardado (já validado) e devolve os adaptadores dele
 * @returns {Promise<{ id: string, pastaDaExecucao: string, branchDaIntegracao: string | null, situacao: string, codigo: number, motivo: string | null, notas: string[] }>}
 * @throws {ErroDeExecucao} nada a retomar, execução sem plano ou fora do plano, uso errado de refazer, integração perdida: antes de mudar o registro (código 2)
 * @throws {Error} o registro não pôde ser gravado nem fechado (código 1)
 */
export async function retomarExecucao({
  id, refazer = [], seguirNoLimite = false, raizDoRepo, pastaTemporaria, pastaDasExecucoes, montar, sinal,
  lerCota = lerDecisaoDaCota, agora = () => new Date(), avisar = () => {},
  gravar, maximoSimultaneo, prazoDoAdaptadorEmMs, prazoDoCheckEmMs, rodarCheck, prazoDoRevisorEmMs,
}) {
  const pastaDaExecucao = localDaExecucao(pastaDasExecucoes, id);
  return comExecucaoTravada(pastaDaExecucao, async () => {
    const registro = await lerRegistro(pastaDaExecucao);
    if (registro.situacao === "concluida") throw new ErroDeExecucao(`a execução ${id} já está concluída: não há o que retomar`);
    const { plano, ondas } = await lerPlanoGuardado(pastaDaExecucao, registro);
    const idsParaRefazer = [...new Set(refazer)];
    const foraDoPlano = idsParaRefazer.filter((parte) => !plano.partes.some((item) => item.id === parte));
    if (foraDoPlano.length > 0) throw new ErroDeExecucao(`--refazer com parte que não está no plano: ${foraDoPlano.join(", ")}`);

    const branch = nomeDaBranchDeIntegracao(id);
    const integracaoExiste = await branchLocalExiste({ raizDoRepo, branch });
    const juntadas = integracaoExiste
      ? await lerJuncoesNaIntegracao({ raizDoRepo, base: registro.base, branchDaIntegracao: branch, idsDasPartes: plano.partes.map((parte) => parte.id) })
      : new Set();
    const reconciliacao = planejarReconciliacao(registro.partes, juntadas);
    const estadoDepois = (parte) => reconciliacao.get(parte.id) ?? parte.estado;
    const prontas = registro.partes.filter((parte) => estadoDepois(parte) === "pronta").map((parte) => parte.id);
    if (!integracaoExiste && prontas.length > 0) {
      throw new ErroDeExecucao(`a branch de integração ${branch} não existe mais, mas há partes prontas (${prontas.join(", ")}): recriá-la as perderia`);
    }
    const naoAguardam = registro.partes.filter((parte) => idsParaRefazer.includes(parte.id) && estadoDepois(parte) !== "aguardando-revisao");
    if (naoAguardam.length > 0) {
      throw new ErroDeExecucao(`--refazer só vale para parte aguardando-revisao: ${naoAguardam.map((parte) => `${parte.id} (${estadoDepois(parte)})`).join(", ")}`);
    }

    const { adaptadores, revisor } = await montar(plano);
    conferirAdaptadoresDoPlano({ plano, adaptadores, revisor });

    const escritor = criarEscritorDoRegistro({ pasta: pastaDaExecucao, registro, agora, gravar });
    const inicio = agora();
    return conduzirExecucao({
      id, plano, ondas, shaDaBase: registro.base, raizDoRepo, pastaTemporaria, pastaDaExecucao, escritor, adaptadores, seguirNoLimite, sinal,
      lerCota, agora, avisar, branchDaIntegracao: integracaoExiste ? branch : null, notas: [...new Set(registro.notas ?? [])],
      prepararIntegracao: async () => {
        await prepararRegistroParaRetomada({ escritor, registro, reconciliacao, idsParaRefazer, seguirNoLimite, inicio });
        avisar(`execução ${id}: retomada; prontas: ${prontas.length}/${plano.partes.length}`);
        if (!integracaoExiste) {
          await criarBranchDeIntegracao({ raizDoRepo, execucao: id, base: registro.base });
          await escritor.acrescentar({ integracao: { branch, base: registro.base } });
          avisar(`execução ${id}: integração recriada em ${branch}`);
        }
        return branch;
      },
      opcoes: { maximoSimultaneo, prazoDoAdaptadorEmMs, prazoDoCheckEmMs, rodarCheck, revisor, prazoDoRevisorEmMs },
    });
  }, avisar);
}
