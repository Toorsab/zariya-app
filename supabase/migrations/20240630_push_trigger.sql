-- ══════════════════════════════════════════════════════════════════════
-- Push Notification Trigger Migration
--
-- PREREQUISITES (run these first if not done):
--   1. Enable the pg_net extension in Supabase Dashboard →
--      Database → Extensions → search "pg_net" → Enable
--   2. Deploy the edge function:
--      npx supabase functions deploy send-push-notification
--   3. Run the previous migration (20240629_connected_settings.sql)
--      so profiles.push_token column exists
--
-- This file is safe to re-run (uses CREATE OR REPLACE + IF NOT EXISTS).
-- ══════════════════════════════════════════════════════════════════════

-- ── 1. Store edge function URL as a setting so we can change it without
--       re-running the migration (update this row after deploying).
-- ──────────────────────────────────────────────────────────────────────
INSERT INTO public.platform_settings (setting_key, setting_value)
VALUES ('edge_fn_push_url',
  'https://bzsnijnvmxosytqzunxp.supabase.co/functions/v1/send-push-notification')
ON CONFLICT (setting_key) DO NOTHING;

-- ── 2. Trigger function: fires on INSERT or UPDATE of bookings ─────────
CREATE OR REPLACE FUNCTION public.notify_push_on_booking_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  _url    text;
  _body   jsonb;
BEGIN
  -- Read the edge function URL from platform_settings
  SELECT setting_value INTO _url
  FROM   public.platform_settings
  WHERE  setting_key = 'edge_fn_push_url';

  IF _url IS NULL OR _url = '' THEN
    RETURN NEW;  -- edge function not configured yet, skip silently
  END IF;

  -- Build the payload
  IF TG_OP = 'INSERT' THEN
    _body := jsonb_build_object(
      'type',   'INSERT',
      'table',  'bookings',
      'record', row_to_json(NEW)::jsonb
    );
  ELSE
    _body := jsonb_build_object(
      'type',       'UPDATE',
      'table',      'bookings',
      'record',     row_to_json(NEW)::jsonb,
      'old_record', row_to_json(OLD)::jsonb
    );
  END IF;

  -- Fire-and-forget HTTP call via pg_net (non-blocking)
  PERFORM net.http_post(
    url     := _url,
    headers := jsonb_build_object('Content-Type', 'application/json'),
    body    := _body
  );

  RETURN NEW;
END;
$$;

-- ── 3. Attach trigger to bookings table ───────────────────────────────
DROP TRIGGER IF EXISTS trg_push_notification ON public.bookings;

CREATE TRIGGER trg_push_notification
  AFTER INSERT OR UPDATE OF status
  ON public.bookings
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_push_on_booking_change();

-- ── 4. Grant pg_net usage to postgres role (needed for SECURITY DEFINER) ─
GRANT USAGE ON SCHEMA net TO postgres;
