-- ══════════════════════════════════════════════════════════════
-- Migration: Dynamic Service Categories (services table)
-- Run this on your Supabase project via the SQL editor or CLI.
-- ══════════════════════════════════════════════════════════════

-- 1. Create the services table
CREATE TABLE IF NOT EXISTS public.services (
  id           uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  service_type text        NOT NULL UNIQUE,
  display_name text        NOT NULL,
  icon         text        NOT NULL DEFAULT '🔧',
  description  text,
  color_hex    text        NOT NULL DEFAULT '#F7F6F2',
  accent_hex   text        NOT NULL DEFAULT '#F5A623',
  sort_order   int         NOT NULL DEFAULT 0,
  is_active    boolean     NOT NULL DEFAULT true,
  created_at   timestamptz DEFAULT now()
);

-- 2. Enable Row Level Security
ALTER TABLE public.services ENABLE ROW LEVEL SECURITY;

-- 3. RLS policies
CREATE POLICY "authenticated can read services"
  ON public.services
  FOR SELECT
  TO authenticated
  USING (true);

-- 4. Seed initial service categories (safe to re-run)
INSERT INTO public.services
  (service_type, display_name, icon, description, color_hex, accent_hex, sort_order, is_active)
VALUES
  ('electrician',   'Electrician',   '⚡', 'Wiring, fitting, repair',    '#FEF3DC', '#F5A623', 0, true),
  ('plumber',       'Plumber',       '🔧', 'Pipes, leakage, fitting',    '#DBEAFE', '#3B82F6', 1, true),
  ('ac_technician', 'AC Technician', '❄️', 'AC gas, service, repair',    '#DCFCE7', '#22C55E', 2, true)
ON CONFLICT (service_type) DO NOTHING;
