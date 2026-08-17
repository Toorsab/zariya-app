-- BUG FIX: admin panel's "Sent Notifications" history was always empty.
-- Root cause: admin-broadcast-notification edge function does a best-effort
-- insert into notification_logs (wrapped in try/catch, logs but doesn't
-- fail the request) and the admin panel's loadNotifHistory() selects from
-- the same table — but the table itself was never created in any
-- migration, so every insert AND every select silently failed against a
-- relation that didn't exist.

CREATE TABLE IF NOT EXISTS public.notification_logs (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title            text NOT NULL,
  body             text NOT NULL,
  audience         text NOT NULL CHECK (audience IN ('all', 'customers', 'workers')),
  recipient_count  integer NOT NULL DEFAULT 0,
  sent_at          timestamptz NOT NULL DEFAULT now(),
  sent_by          uuid REFERENCES public.profiles(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_notification_logs_sent_at
  ON public.notification_logs (sent_at DESC);

ALTER TABLE public.notification_logs ENABLE ROW LEVEL SECURITY;

-- Same admin-check pattern used across the rest of the admin panel tables
-- (cities_write_admin, platform_settings, etc.) — role='admin' OR is_admin=true.
CREATE POLICY notification_logs_admin_all ON public.notification_logs
  FOR ALL
  USING (EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND (role = 'admin' OR is_admin = true)))
  WITH CHECK (EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND (role = 'admin' OR is_admin = true)));
