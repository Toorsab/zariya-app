/**
 * Pagination utility for Supabase range-based (server-side) pagination.
 *
 * Use this instead of loading a full table and slicing client-side.
 * Supabase's `.range(start, end)` is inclusive on both ends.
 */

export const DEFAULT_PAGE_SIZE = 20;

/**
 * Returns the { from, to } range for a given page number and page size,
 * ready to pass into supabase's `.range(from, to)`.
 *
 * @param {number} page - 1-based page number
 * @param {number} pageSize
 */
export function getRangeForPage(page, pageSize = DEFAULT_PAGE_SIZE) {
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;
  return { from, to };
}

/**
 * Wraps a Supabase query builder with `.range()` and requests an exact
 * total count in the same round-trip, so the caller can compute total
 * pages without a second query.
 *
 * Usage:
 *   const { data, error, count } = await fetchPage(
 *     supabase.from('bookings').select('*', { count: 'exact' }).eq('customer_id', id).order('created_at', { ascending: false }),
 *     page,
 *     pageSize
 *   );
 *
 * NOTE: the `.select(..., { count: 'exact' })` part must be set by the
 * caller (this utility only applies the range), since the select columns
 * differ per screen.
 *
 * @param {object} query - a Supabase query builder (already has .select(), .eq(), .order() etc. applied)
 * @param {number} page - 1-based page number
 * @param {number} pageSize
 */
export async function fetchPage(query, page = 1, pageSize = DEFAULT_PAGE_SIZE) {
  const { from, to } = getRangeForPage(page, pageSize);
  return query.range(from, to);
}

/**
 * Computes total page count from a total row count and page size.
 */
export function getTotalPages(totalCount, pageSize = DEFAULT_PAGE_SIZE) {
  if (!totalCount || totalCount <= 0) return 1;
  return Math.ceil(totalCount / pageSize);
}

/**
 * Simple state shape factory for screens managing pagination locally.
 * Not required to use — just a convenience default.
 */
export function createPaginationState(pageSize = DEFAULT_PAGE_SIZE) {
  return {
    page: 1,
    pageSize,
    totalCount: 0,
    hasMore: false,
  };
}
