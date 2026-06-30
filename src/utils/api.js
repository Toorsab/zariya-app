/**
 * General-purpose Supabase query helpers that combine the other utils
 * (pagination, retry, error handling) into a few common shapes used
 * across the screens. Screens can still call supabase directly for
 * one-off cases — this file exists to avoid copy-pasting the same
 * "fetch a page + handle error + retry" boilerplate everywhere.
 */

import { fetchPage } from './pagination';
import { retryAsync } from './retry';
import { logSupabaseError } from './errors';

/**
 * Fetches one page of results from a Supabase query, with retry on
 * transient failures and consistent error logging.
 *
 * @param {object} query - a Supabase query builder with .select(..., { count: 'exact' }) and any .eq()/.order() already applied
 * @param {number} page - 1-based page number
 * @param {number} pageSize
 * @param {string} context - human-readable label for error logs
 * @returns {Promise<{ data: any[], count: number, error: object|null }>}
 */
export async function fetchPaginated(query, page, pageSize, context) {
  const result = await retryAsync(() => fetchPage(query, page, pageSize), 3);
  const { data, error, count } = result;
  if (error) {
    logSupabaseError(error, context);
    return { data: [], count: 0, error };
  }
  return { data: data || [], count: count || 0, error: null };
}

/**
 * Deduplicates an array of objects by `id`, keeping the last occurrence
 * of each id. Useful after merging realtime events into a list, or after
 * combining multiple fetched pages.
 *
 * @param {Array<{id: any}>} items
 * @returns {Array<{id: any}>}
 */
export function dedupeById(items) {
  return [...new Map(items.map((item) => [item.id, item])).values()];
}
