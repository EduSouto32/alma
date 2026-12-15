// The sentence the record keeps when the check did not pass. Pure function.

/** @param {{ codigo: number | null, prazoEsgotado: boolean, abortado?: boolean }} resultado  @param {string} log  @param {number} prazoEmMs */
export function describeCheckFailure({ codigo, prazoEsgotado, abortado = false }, log, prazoEmMs) {
  const reason = abortado
    ? "was interrupted"
    : prazoEsgotado ? `exceeded the time limit of ${prazoEmMs} ms and was stopped` : `exited with code ${codigo}`;
  return `the check ${reason}; log at ${log}`;
}
