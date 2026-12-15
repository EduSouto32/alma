// Links SIGINT and SIGTERM to an AbortController: the first signal aborts the execution (the children die and the record is closed).
// Returns the function that removes the handlers; a second Ctrl+C, with no handler, ends the process for good.

/**
 * @param {AbortController} controller
 * @param {Pick<NodeJS.Process, "once" | "off">} [proc]
 * @returns {() => void} detach
 */
export function linkInterruption(controller, proc = process) {
  const signals = ["SIGINT", "SIGTERM"];
  const onInterrupt = () => controller.abort();
  for (const signal of signals) proc.once(signal, onInterrupt);
  return () => {
    for (const signal of signals) proc.off(signal, onInterrupt);
  };
}
