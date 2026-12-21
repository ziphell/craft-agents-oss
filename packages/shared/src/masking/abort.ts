/**
 * Cooperative cancellation for masking work.
 *
 * Masking a long transcript runs chunk by chunk through the model, so it can stop between
 * chunks without killing a thread or a process: callers pass an `AbortSignal`, the pipeline
 * forwards it to the detector, and every loop checks it before doing more work.
 *
 * Aborts are errors with `name === 'AbortError'` (the shape `DOMException` uses), and they are
 * rethrown rather than swallowed by the masking refusals: a stopped pass is "not done", not
 * "refused to mask", so it must not be turned into a redaction marker or a dropped save.
 */

/** Build an error whose `name` is `AbortError`, using the signal's reason when it has one. */
export function createAbortError(reason?: unknown): Error {
  const message = reason instanceof Error
    ? reason.message
    : typeof reason === 'string' && reason
      ? reason
      : 'The operation was aborted';
  const error = new Error(message);
  error.name = 'AbortError';
  return error;
}

export function isAbortError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { name?: unknown }).name === 'AbortError';
}

/** Throw an `AbortError` if the signal has fired. Cheap enough to call before every chunk. */
export function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) throw createAbortError(signal.reason);
}
