-- restrict_message_update_to_read_at is a trigger function, not meant to
-- be called directly via PostgREST RPC. Revoke public EXECUTE so it's
-- only invokable by the trigger itself (which runs with the privileges
-- of the function owner regardless of these grants).
REVOKE EXECUTE ON FUNCTION public.restrict_message_update_to_read_at() FROM PUBLIC, anon, authenticated;
