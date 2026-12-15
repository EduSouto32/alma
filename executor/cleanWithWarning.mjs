// Runs the cleanup at the end of the execution. If it fails, it only warns: the result and the exit code are already decided,
// and failing to delete a temporary folder changes neither nor hides them.

/** @param {() => Promise<void>} cleanup @param {(line: string) => void} warn */
export async function cleanWithWarning(cleanup, warn) {
  try {
    await cleanup();
  } catch (error) {
    warn(`Warning: could not delete the standard's temporary folder (${error.message}); delete it by hand.`);
  }
}
