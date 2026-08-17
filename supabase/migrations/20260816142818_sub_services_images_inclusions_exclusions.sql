ALTER TABLE public.sub_services
  ADD COLUMN IF NOT EXISTS image_url text,
  ADD COLUMN IF NOT EXISTS inclusions jsonb DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS exclusions jsonb DEFAULT '[]'::jsonb;
