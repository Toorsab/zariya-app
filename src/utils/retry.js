/**
 * Network resilience: retry an async operation with exponential backoff.
 *
 * Use for critical, idempotent requests where a transient network blip
 * shouldn't surface as a hard failure to the user — e.g. loading the
 * worker's active job list, fetching platform settings, fetching the
 * current user's profile.
 *
 * Do NOT use for non-idempotent writes you don't want to risk duplicating
 * (e.g. inserting a booking, inserting a dispute) unless the operation is
 * safe to run twice or you've added idempotency on the backend.
 *
 * Usage:
 *   const { data, error } = await retryAsync(
 *     () => supabase.from('bookings').select('*').eq('customer_id', id),
 *     3
 *   );
 */

const DEFAULT_BASE_DELAY_MS = 500;

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * @param {() => Promise<any>} fn - function returning a promise to retry. For
 *   Supabase calls, this should resolve to { data, error } — a returned
 *   `error` is treated as a retryable failure unless `shouldRetry` says no.
 * @param {number} maxAttempts - total attempts including the first (default 3)
 * @param {object} [options]
 * @param {number} [options.baseDelayMs] - base delay before the first retry (default 500ms)
 * @param {(error: any) => boolean} [options.shouldRetry] - return false to stop retrying
 *   immediately (e.g. for 4xx/validation errors that won't succeed on retry)
 * @returns {Promise<any>} the resolved value of fn() on success, or the last
 *   result/error if all attempts are exhausted
 */
export async function retryAsync(fn, maxAttempts = 3, options = {}) {
  const baseDelayMs = options.baseDelayMs ?? DEFAULT_BASE_DELAY_MS;
  const shouldRetry = options.shouldRetry ?? defaultShouldRetry;

  let lastResult;
  let lastError;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const result = await fn();

      // Supabase-style result: { data, error }
      if (result && typeof result === 'object' && 'error' in result) {
        if (!result.error) return result; // success
        lastResult = result;
        if (attempt === maxAttempts || !shouldRetry(result.error)) return result;
      } else {
        // Plain promise that resolved — treat as success
        return result;
      }
    } catch (e) {
      lastError = e;
      if (attempt === maxAttempts || !shouldRetry(e)) throw e;
    }

    // Exponential backoff: baseDelay * 2^(attempt-1), e.g. 500ms, 1000ms, 2000ms...
    const waitMs = baseDelayMs * 2 ** (attempt - 1);
    await delay(waitMs);
  }

  // Should not normally be reached, but guards against falling through.
  if (lastResult) return lastResult;
  throw lastError;
}

/**
 * Default retry predicate: retries on network-ish failures, does NOT retry
 * on errors that are almost certainly going to fail again (auth errors,
 * RLS permission denials, validation errors) since hammering those wastes
 * time and can look like the app is "stuck" to the user.
 */
function defaultShouldRetry(error) {
  if (!error) return false;
  const message = (error.message || '').toLowerCase();
  const nonRetryableHints = [
    'permission denied',
    'jwt',
    'invalid',
    'not authorized',
    'rls',
    'violates',
    'duplicate key',
    'no rows', // e.g. .single() finding zero rows (PGRST116) — won't fix itself on retry
  ];
  return !nonRetryableHints.some((hint) => message.includes(hint));
}
