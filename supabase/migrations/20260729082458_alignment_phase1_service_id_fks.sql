ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS service_id uuid REFERENCES public.services(id);
CREATE INDEX IF NOT EXISTS profiles_service_id_idx ON public.profiles (service_id);

ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS service_id uuid REFERENCES public.services(id);
CREATE INDEX IF NOT EXISTS bookings_service_id_idx ON public.bookings (service_id);

UPDATE public.profiles p
SET service_id = s.id
FROM public.services s
WHERE p.service_type = s.service_type AND p.service_id IS NULL;

UPDATE public.bookings b
SET service_id = s.id
FROM public.services s
WHERE b.service_type = s.service_type AND b.service_id IS NULL;

GRANT SELECT (service_id) ON public.profiles TO anon, authenticated;
GRANT SELECT (service_id) ON public.bookings TO anon, authenticated;
