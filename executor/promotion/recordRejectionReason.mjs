// What the record and the integration's tip say about being able to promote. Pure function; null when it can.

/**
 * @param {{ id: string, status?: string, integration?: { branch?: string, sha?: string | null }, promotion?: { branch: string, sha: string } }} record
 * @param {string} integrationTip the commit the integration branch is at now
 * @returns {string | null}
 */
export function recordRejectionReason(record, integrationTip) {
  if (record.promotion) {
    return `execution ${record.id} was already promoted to ${record.promotion.branch} (commit ${record.promotion.sha})`;
  }
  if (record.status !== "completed") {
    return `execution ${record.id} is not finished (status: ${record.status ?? "no status"})`;
  }
  const { branch, sha } = record.integration ?? {};
  if (!branch || !sha) return `the record of execution ${record.id} has no integration (branch and sha)`;
  if (integrationTip !== sha) {
    return `the integration ${branch} moved after the execution: the record says ${sha}, the branch is at ${integrationTip}`;
  }
  return null;
}
