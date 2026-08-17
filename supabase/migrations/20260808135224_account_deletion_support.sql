-- Account deletion support: soft-delete tracking columns on profiles.
-- Used by the delete-my-account edge function: when a user requests account
-- deletion but has booking/message/call/dispute history (FK-referenced by
-- other tables), we can't hard-delete the profile row without breaking the
-- other party's history — so we anonymize the row instead (clear PII) and
-- flag it here, keeping the row (and history) intact. Users with zero
-- history get a normal hard delete instead.

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS is_deleted boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS deleted_at timestamptz;

CREATE INDEX IF NOT EXISTS idx_profiles_is_deleted
  ON public.profiles (is_deleted) WHERE is_deleted = true;
