-- CRITICAL correction to the previous migration. Postgres grants EXECUTE
-- on newly created functions to the PUBLIC pseudo-role by default, unless
-- explicitly revoked. REVOKE ... FROM anon, authenticated alone does NOT
-- close this — every role (including anon) is implicitly a member of
-- PUBLIC, so the PUBLIC grant alone was still letting anon call these
-- functions directly, confirmed live: `SET ROLE anon; SELECT
-- send_scheduled_booking_reminders();` succeeded even after the previous
-- migration. This revokes from PUBLIC too, which is the actual fix.

REVOKE EXECUTE ON FUNCTION public.notify_booking_change() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.notify_push_on_booking_change() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.notify_push_on_new_message() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.validate_booking_status_transition() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.restrict_booking_update_fields() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.protect_profile_privileged_columns() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.compute_booking_price() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.enforce_booking_pricing() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.expire_stale_pending_bookings() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.send_scheduled_booking_reminders() FROM PUBLIC;
