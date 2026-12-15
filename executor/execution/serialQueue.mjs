// A queue that runs one task at a time: whoever asks waits for the previous ones to finish. It serves the operations that touch the repository
// and the execution record, which have a single writer.

/** @returns {<T>(task: () => Promise<T> | T) => Promise<T>} */
export function createSerialQueue() {
  let previous = Promise.resolve();
  return (task) => {
    const execution = previous.then(task);
    // The failure belongs to whoever asked for the task (the promise returned to them rejects); the queue only moves on to the next one.
    previous = execution.then(() => {}, () => {});
    return execution;
  };
}
