// O miolo comum de executarPlano e retomarExecucao: prepara a integração, roda as ondas, roda o check final se tudo
// ficou pronto e fecha o registro. Depois que o registro existe, a execução SEMPRE o fecha, qualquer que seja o erro.
import { rodarAsOndas } from "./rodarAsOndas.mjs";
import { criarFilaSerial } from "./filaSerial.mjs";
import { fecharExecucao } from "./fecharExecucao.mjs";
import { verificarIntegracao } from "./verificarIntegracao.mjs";

/**
 * @param {{
 *   id: string, plano: import("../plano/validarPlano.mjs").Plano, ondas: string[][], shaDaBase: string,
 *   raizDoRepo: string, pastaTemporaria: string, pastaDaExecucao: string, escritor: ReturnType<typeof import("./escritorDoRegistro.mjs").criarEscritorDoRegistro>,
 *   adaptadores: Record<string, Function>, seguirNoLimite: boolean, sinal?: AbortSignal,
 *   lerCota: () => Promise<string>, agora: () => Date, avisar: (linha: string) => void,
 *   notas?: string[], branchDaIntegracao?: string | null (a que já existe, para o fechamento não apagá-la do registro se o preparo falhar),
 *   prepararIntegracao: () => Promise<string>,
 *   opcoes?: { maximoSimultaneo?: number, prazoDoAdaptadorEmMs?: number, prazoDoCheckEmMs?: number, rodarCheck?: Function, revisor?: Function, prazoDoRevisorEmMs?: number }
 * }} dados prepararIntegracao devolve a branch de integração (cria ou confere); o erro dela vira erro de infraestrutura
 */
export async function conduzirExecucao({
  id, plano, ondas, shaDaBase, raizDoRepo, pastaTemporaria, pastaDaExecucao, escritor, adaptadores, seguirNoLimite, sinal,
  lerCota, agora, avisar, notas = [], branchDaIntegracao: branchConhecida = null, prepararIntegracao, opcoes = {},
}) {
  const filaDoGit = criarFilaSerial();
  let branchDaIntegracao = branchConhecida;
  let paradaPelaCota = false;
  let checkFinal = null;
  let erroDeInfra = null;
  try {
    branchDaIntegracao = await prepararIntegracao();
    const contexto = {
      execucao: id, check: plano.check, raizDoRepo, branchDaIntegracao, pastaTemporaria, pastaDaExecucao,
      escritor, filaDoGit, adaptadores, avisar, notas, sinal, ...opcoes,
    };
    paradaPelaCota = await rodarAsOndas({ plano, ondas, contexto, escritor, seguirNoLimite, lerCota, avisar });
    const todasProntas = escritor.registro().partes.every((parte) => parte.estado === "pronta");
    if (!paradaPelaCota && todasProntas && !sinal?.aborted) {
      checkFinal = await verificarIntegracao({
        raizDoRepo, execucao: id, branchDaIntegracao, pastaTemporaria, pastaDaExecucao, check: plano.check,
        idsDasPartes: plano.partes.map((parte) => parte.id), filaDoGit, prazoEmMs: opcoes.prazoDoCheckEmMs, rodarCheck: opcoes.rodarCheck, sinal,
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
