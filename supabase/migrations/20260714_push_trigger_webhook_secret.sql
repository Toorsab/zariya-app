-- ============================================================================
-- Zariya — Webhook secret verification for send-push-notification (verified-
-- bugs-pass item #10 in the audit list, "send-push-notification shared-secret
-- verification")
--
-- 20240630_push_trigger.sql's notify_push_on_booking_change() calls the
-- send-push-notification edge function with no way for that function to
-- verify the request genuinely came from THIS trigger — the function's URL
-- isn't secret (stored in platform_settings, guessable from the project
-- ref), so anyone who found it could POST a fake payload with a real
-- worker_id/customer_id and attacker-chosen text, triggering a real push
-- notification to a real user.
--
-- This migration layers a fix on top via CREATE OR REPLACE (doesn't touch
-- the original file — that one's already been applied, editing it in place
-- risks the CLI's migration tracking getting confused about what changed).
--
-- PREREQUISITE — run this FIRST, replacing <YOUR_SECRET> with a real random
-- value (e.g. `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`):
--
--   SELECT vault.create_secret('<YOUR_SECRET>', 'push_webhook_secret',
--     'Shared secret between push_trigger and send-push-notification edge function');
--
-- ALSO set the same value as an edge function secret and redeploy:
--   supabase secrets set PUSH_WEBHOOK_SECRET=<YOUR_SECRET>
--   supabase functions deploy send-push-notification
--
-- (The edge function's own code change — checking this header — is a
-- separate code file, not SQL: supabase/functions/send-push-notification/index.ts)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.notify_push_on_booking_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _url    text;
  _body   jsonb;
  _secret text;
BEGIN
  -- Read the edge function URL from platform_settings
  SELECT setting_value INTO _url
  FROM   public.platform_settings
  WHERE  setting_key = 'edge_fn_push_url';

  IF _url IS NULL OR _url = '' THEN
    RETURN NEW;  -- edge function not configured yet, skip silently
  END IF;

  -- SECURITY FIX: fetch the shared secret from Vault (never from a plain
  -- table — platform_settings is client-readable) so the edge function can
  -- verify this request genuinely came from this trigger. If the secret
  -- hasn't been set up yet (see prerequisite above), this is just NULL and
  -- the edge function rejects the request with 401 — a safe default, not a
  -- silent bypass.
  SELECT decrypted_secret INTO _secret
  FROM vault.decrypted_secrets
  WHERE name = 'push_webhook_secret';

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
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-webhook-secret', _secret
    ),
    body    := _body
  );

  RETURN NEW;
END;
$$;

-- Trigger itself is unchanged (still points at the same function name) —
-- no need to re-run the DROP TRIGGER/CREATE TRIGGER from the original file.
