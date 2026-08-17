-- BUG FIX: after admin-delete-user anonymizes a user with job history
-- (name -> "Deleted User", is_deleted = true, row kept for FK/history
-- integrity — see account_deletion_support migration), the row still
-- appeared in the admin panel's worker/customer tables because
-- admin_list_workers / admin_list_customers select ALL rows for that
-- role with no is_deleted filter. So "Delete" looked like it did nothing
-- for any user with booking history, even though the anonymize itself
-- worked correctly. Excluding is_deleted rows here makes the admin panel
-- match the actual behaviour: gone from the list, same as a real delete,
-- while the anonymized row (and the other party's history) stays intact
-- underneath.

CREATE OR REPLACE FUNCTION public.admin_list_workers()
RETURNS SETOF public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND (role = 'admin' OR is_admin = true)
  ) THEN
    RAISE EXCEPTION 'Not authorized: admin access required' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT * FROM public.profiles
  WHERE role = 'worker' AND is_deleted = false
  ORDER BY created_at DESC;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_list_customers()
RETURNS SETOF public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND (role = 'admin' OR is_admin = true)
  ) THEN
    RAISE EXCEPTION 'Not authorized: admin access required' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT * FROM public.profiles
  WHERE role = 'customer' AND is_deleted = false
  ORDER BY created_at DESC;
END;
$$;
