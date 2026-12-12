// O que o registro e a ponta da integração dizem sobre poder promover. Função pura; null quando pode.

/**
 * @param {{ id: string, situacao?: string, integracao?: { branch?: string, sha?: string | null }, promocao?: { branch: string, sha: string } }} registro
 * @param {string} pontaDaIntegracao o commit em que a branch de integração está agora
 * @returns {string | null}
 */
export function motivoDaRecusaDoRegistro(registro, pontaDaIntegracao) {
  if (registro.promocao) {
    return `a execução ${registro.id} já foi promovida para ${registro.promocao.branch} (commit ${registro.promocao.sha})`;
  }
  if (registro.situacao !== "concluida") {
    return `a execução ${registro.id} não está concluída (situação: ${registro.situacao ?? "sem situação"})`;
  }
  const { branch, sha } = registro.integracao ?? {};
  if (!branch || !sha) return `o registro da execução ${registro.id} não tem a integração (branch e sha)`;
  if (pontaDaIntegracao !== sha) {
    return `a integração ${branch} andou depois da execução: o registro diz ${sha}, a branch está em ${pontaDaIntegracao}`;
  }
  return null;
}
