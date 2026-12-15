// What the record and the integration's tip say about being able to promote. Pure function; null when it can.

/**
 * @param {{ id: string, situacao?: string, integracao?: { branch?: string, sha?: string | null }, promocao?: { branch: string, sha: string } }} record
 * @param {string} integrationTip the commit the integration branch is at now
 * @returns {string | null}
 */
export function recordRejectionReason(record, integrationTip) {
  if (record.promocao) {
    return `execution ${record.id} was already promoted to ${record.promocao.branch} (commit ${record.promocao.sha})`;
  }
  if (record.situacao !== "concluida") {
    return `execution ${record.id} is not finished (status: ${record.situacao ?? "no status"})`;
  }
  const { branch, sha } = record.integracao ?? {};
  if (!branch || !sha) return `the record of execution ${record.id} has no integration (branch and sha)`;
  if (integrationTip !== sha) {
    return `the integration ${branch} moved after the execution: the record says ${sha}, the branch is at ${integrationTip}`;
  }
  return null;
}
