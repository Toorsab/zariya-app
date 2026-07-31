-- Security hardening flagged by Supabase's advisor — these 4 functions
-- didn't have search_path pinned, which is a defense-in-depth measure
-- against search_path-hijacking (a malicious schema/object earlier in a
-- caller's search_path could theoretically shadow an unqualified
-- reference inside the function). Zero behavior change — these functions
-- already only reference public.* objects; this just makes that explicit
-- and closes the theoretical gap.

ALTER FUNCTION public.calculate_booking_commission() SET search_path = public;
ALTER FUNCTION public.update_worker_stats() SET search_path = public;
ALTER FUNCTION public.notify_booking_change() SET search_path = public;
ALTER FUNCTION public.slot_start_time(text) SET search_path = public;
