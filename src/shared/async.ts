export const sleep = (ms: number): Promise<void> => new Promise(resolve => setTimeout(resolve, ms));

export const errorMessage = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/**
 * Runs tasks one at a time, in the order they were queued. Used for read-modify-write storage
 * updates and for user actions, so fast double clicks can't interleave.
 */
export function createQueue(): <T>(task: () => Promise<T>) => Promise<T> {
  let tail: Promise<unknown> = Promise.resolve();
  return task => {
    const run = tail.then(task);
    tail = run.catch(() => undefined);
    return run;
  };
}
