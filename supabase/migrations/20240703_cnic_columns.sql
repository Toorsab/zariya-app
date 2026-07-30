-- Add CNIC photo path columns to profiles
-- These store storage paths (not public URLs) since verification-docs is a private bucket
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS cnic_front_url TEXT,
  ADD COLUMN IF NOT EXISTS cnic_back_url TEXT;
