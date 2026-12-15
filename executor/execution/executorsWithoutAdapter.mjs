// Os erros de um plano que tem parte cujo executor principal não tem adaptador. A reserva é opcional e não entra na
// conta: sem ela, chooseExecutor deixa a parte com o principal ou em espera. Função pura.
import { ROLES } from "../plan/roles.mjs";

/**
 * @param {{ partes: { id: string, papel: string }[] }} plano plano já validado
 * @param {string[]} executoresComAdaptador
 * @returns {string[]}
 */
export function executorsWithoutAdapter(plano, executoresComAdaptador) {
  return plano.partes
    .filter((parte) => !executoresComAdaptador.includes(ROLES[parte.papel].executor))
    .map((parte) => `parte "${parte.id}": o papel "${parte.papel}" é do executor "${ROLES[parte.papel].executor}", que não tem adaptador`);
}
