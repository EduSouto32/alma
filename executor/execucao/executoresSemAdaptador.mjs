// Os erros de um plano que tem parte cujo executor principal não tem adaptador. A reserva é opcional e não entra na
// conta: sem ela, escolherExecutor deixa a parte com o principal ou em espera. Função pura.
import { PAPEIS } from "../plano/papeis.mjs";

/**
 * @param {{ partes: { id: string, papel: string }[] }} plano plano já validado
 * @param {string[]} executoresComAdaptador
 * @returns {string[]}
 */
export function executoresSemAdaptador(plano, executoresComAdaptador) {
  return plano.partes
    .filter((parte) => !executoresComAdaptador.includes(PAPEIS[parte.papel].executor))
    .map((parte) => `parte "${parte.id}": o papel "${parte.papel}" é do executor "${PAPEIS[parte.papel].executor}", que não tem adaptador`);
}
