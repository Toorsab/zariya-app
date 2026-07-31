-- Security hardening, zero logic change. Supabase's advisor flagged that
-- several trigger-only and cron-only functions were callable directly via
-- PostgREST RPC (e.g. anyone, unauthenticated, could POST to
-- /rest/v1/rpc/send_scheduled_booking_reminders or
-- /rest/v1/rpc/expire_stale_pending_bookings and force-run them on demand
-- — these were only ever meant to run via pg_cron or as a table trigger,
-- never as a public API endpoint).
--
-- REVOKE EXECUTE does not affect trigger invocation (triggers fire under
-- the table owner's context, not through the PostgREST/RPC role check)
-- and does not affect pg_cron invocation (runs as the role that scheduled
-- the job, not anon/authenticated) — so this cannot break any existing
-- flow, it only closes an unintended direct-RPC-call path.
--
-- Deliberately NOT touching: get_my_profile, get_email_by_phone,
-- admin_list_workers, admin_list_customers, admin_get_profile_by_id,
-- admin_list_verification_queue, admin_count_push_recipients — these are
-- genuinely meant to be called directly by the app, and already have
-- their own internal auth checks.

REVOKE EXECUTE ON FUNCTION public.notify_booking_change() FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.notify_push_on_booking_change() FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.notify_push_on_new_message() FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.validate_booking_status_transition() FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.restrict_booking_update_fields() FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.protect_profile_privileged_columns() FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.compute_booking_price() FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.enforce_booking_pricing() FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.expire_stale_pending_bookings() FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.send_scheduled_booking_reminders() FROM anon, authenticated;
