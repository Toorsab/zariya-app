-- ══════════════════════════════════════════════════════════════════════
-- Step 4 Migration — Working Hours + Email columns
-- Run in Supabase SQL Editor after Step 1, 2, 3 migrations.
-- Both statements use IF NOT EXISTS — safe to re-run.
-- ══════════════════════════════════════════════════════════════════════

-- Feature 2: Worker working hours
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS working_hours jsonb
  DEFAULT '{"morning":true,"afternoon":true,"evening":false}'::jsonb;

-- Feature 3: Store email at signup so admin panel can display it.
-- NOTE: This will be empty for users registered before this migration.
--       New signups will populate it because AuthContext.signUp() now
--       writes email into the profiles row.
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS email text;
