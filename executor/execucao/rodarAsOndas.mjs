// Percorre as ondas na ordem. Só as partes pendentes rodam: numa execução nova são todas; na retomada, as que ainda faltam.
import { escolherExecutor } from "./escolherExecutor.mjs";
import { partesAdiadasPorDependencia } from "./partesAdiadasPorDependencia.mjs";
import { partesBloqueadasPorDependencia } from "./partesBloqueadasPorDependencia.mjs";
import { rodarOnda } from "./rodarOnda.mjs";

/**
 * Antes de cada onda, cada parte ganha um executor pela cota (ver escolherExecutor). As que esperam (e as que dependem de
 * parte pendente) não rodam e ficam pendentes; as outras seguem. Falha ou bloqueio na dependência vence a espera: a parte fica bloqueada.
 * @returns {Promise<boolean>} true se alguma parte ficou pendente pela cota
 */
export async function rodarAsOndas({ plano, ondas, contexto, escritor, seguirNoLimite, lerCota, avisar }) {
  const partesPorId = new Map(plano.partes.map((parte) => [parte.id, parte]));
  const disponiveis = Object.keys(contexto.adaptadores);
  let paradaPelaCota = false;
  for (const [indice, ondaDoPlano] of ondas.entries()) {
    if (contexto.sinal?.aborted) return paradaPelaCota;
    const registradas = new Map(escritor.registro().partes.map((parte) => [parte.id, parte]));
    const estados = new Map([...registradas].map(([id, parte]) => [id, parte.estado]));
    const onda = ondaDoPlano.filter((parte) => estados.get(parte) === "pendente");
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
    const aRodar = [];
    const seguram = [];
    const esperas = adiadas.map(({ id, motivo }) => ({ id, motivo }));
    if (queDevemRodar.length > 0) {
      // Quem segue no limite não lê a cota: sem decisão, ninguém troca nem espera por ela.
      const decisao = seguirNoLimite ? null : await lerCota();
      for (const parte of queDevemRodar) {
        const escolha = escolherExecutor({ parte, partes: plano.partes, decisao, disponiveis, gravado: executorGravado(registradas.get(parte.id)) });
        if (escolha.espera) {
          seguram.push(`${parte.id} (${escolha.espera})`);
          esperas.push({ id: parte.id, motivo: escolha.espera });
        } else aRodar.push({ parte, ...escolha });
      }
    }
    if (seguram.length > 0) {
      avisar(`onda ${indice + 1}: ficam pendentes pela cota: ${seguram.join(", ")} (use --seguir-no-limite para rodar assim mesmo)`);
    }
    if (adiadas.length > 0) avisar(`onda ${indice + 1}: esperam parte pendente pela cota: ${adiadas.map(({ id, motivo }) => `${id} (${motivo})`).join(", ")}`);
    for (const { id, motivo } of esperas) await escritor.anotarEspera(id, motivo);
    paradaPelaCota ||= esperas.length > 0;
    if (aRodar.length > 0) await rodarOnda({ escolhidas: aRodar, contexto });
  }
  return paradaPelaCota;
}

/**
 * A escolha da última tentativa que teve executor. A parte que voltou a pendente a leva no histórico; a que nunca rodou
 * (ou só tem tentativas de registro antigo, sem executor) é escolhida do zero.
 */
function executorGravado(registrada) {
  const tentativa = [...(registrada.historico ?? []), registrada].findLast((item) => item.executor);
  return tentativa ? { executor: tentativa.executor, motivoDaTroca: tentativa.motivoDaTroca ?? null } : null;
}
