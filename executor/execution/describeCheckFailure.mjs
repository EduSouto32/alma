// The sentence the record keeps when the check did not pass. Pure function.

/** @param {{ code: number | null, timedOut: boolean, aborted?: boolean }} result  @param {string} log  @param {number} timeoutMs */
export function describeCheckFailure({ code, timedOut, aborted = false }, log, timeoutMs) {
  const reason = aborted
    ? "was interrupted"
    : timedOut ? `exceeded the time limit of ${timeoutMs} ms and was stopped` : `exited with code ${code}`;
  return `the check ${reason}; log at ${log}`;
}
