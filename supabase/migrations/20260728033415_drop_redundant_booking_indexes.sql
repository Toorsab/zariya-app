-- Scale-readiness: zero functionality change, pure index cleanup. Every
-- index adds write overhead (every INSERT/UPDATE on bookings updates ALL
-- its indexes) — at current scale (tiny table) this is invisible, but it
-- compounds linearly as bookings grow, so fixing now is cheaper than
-- fixing later. Found 3 genuinely redundant indexes:
--   idx_bookings_status    — byte-for-byte duplicate of bookings_status_idx
--   idx_bookings_customer_id — strict subset of bookings_customer_created_idx
--                              (customer_id, created_at DESC); any query
--                              that could use the single-column index can
--                              equally use the composite index's leading
--                              column, so the single-column one adds
--                              nothing.
--   idx_bookings_worker_id   — same reasoning, subset of
--                              bookings_worker_created_idx
-- NOT dropping idx_bookings_created_at — it lacks a customer/worker
-- prefix, so it's independently useful for global created_at ordering
-- (e.g. admin panel queries not filtered by customer/worker).

DROP INDEX IF EXISTS public.idx_bookings_status;
DROP INDEX IF EXISTS public.idx_bookings_customer_id;
DROP INDEX IF EXISTS public.idx_bookings_worker_id;
