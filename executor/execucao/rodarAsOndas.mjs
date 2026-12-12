// Percorre as ondas na ordem. Só as partes pendentes rodam: numa execução nova são todas; na retomada, as que ainda faltam.
import { iasDaParteNoLimite } from "./iasDaParteNoLimite.mjs";
import { partesAdiadasPorDependencia } from "./partesAdiadasPorDependencia.mjs";
import { partesBloqueadasPorDependencia } from "./partesBloqueadasPorDependencia.mjs";
import { rodarOnda } from "./rodarOnda.mjs";

/**
 * Antes de cada onda, as partes cuja IA está no limite (e as que dependem de parte pendente) não rodam e ficam pendentes;
 * as outras seguem. Falha ou bloqueio na dependência vence a espera: a parte fica bloqueada.
 * @returns {Promise<boolean>} true se alguma parte ficou pendente pela cota
 */
export async function rodarAsOndas({ plano, ondas, contexto, escritor, seguirNoLimite, lerCota, avisar }) {
  const partesPorId = new Map(plano.partes.map((parte) => [parte.id, parte]));
  let paradaPelaCota = false;
  for (const [indice, ondaDoPlano] of ondas.entries()) {
    if (contexto.sinal?.aborted) return paradaPelaCota;
    const estados = new Map(escritor.registro().partes.map((parte) => [parte.id, parte.estado]));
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
