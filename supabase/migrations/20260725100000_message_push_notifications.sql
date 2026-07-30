-- Adds push notifications for new chat messages — previously the
-- `messages` table had zero trigger of any kind (only indexes + RLS),
-- so nobody was ever notified of a new chat message unless the app was
-- already open on that exact chat screen. Reuses the exact same
-- webhook-secret pattern as notify_push_on_booking_change() (same
-- platform_settings.edge_fn_push_url lookup, same Vault secret) so both
-- triggers hit the same send-push-notification edge function, which is
-- extended (separate file, supabase/functions/send-push-notification/index.ts)
-- to branch on payload.table.

CREATE OR REPLACE FUNCTION public.notify_push_on_new_message()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _url    text;
  _secret text;
BEGIN
  SELECT setting_value INTO _url
  FROM public.platform_settings
  WHERE setting_key = 'edge_fn_push_url';

  IF _url IS NULL OR _url = '' THEN
    RETURN NEW; -- edge function not configured yet, skip silently
  END IF;

  SELECT decrypted_secret INTO _secret
  FROM vault.decrypted_secrets
  WHERE name = 'push_webhook_secret';

  PERFORM net.http_post(
    url     := _url,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-webhook-secret', _secret
    ),
    body := jsonb_build_object(
      'type',   'INSERT',
      'table',  'messages',
      'record', row_to_json(NEW)::jsonb
    )
  );

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_push_notification_message ON public.messages;
CREATE TRIGGER trg_push_notification_message
AFTER INSERT ON public.messages
FOR EACH ROW EXECUTE FUNCTION public.notify_push_on_new_message();
