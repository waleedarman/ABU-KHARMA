-- Trigger helper must not be callable via PostgREST RPC.
revoke all on function public.enforce_order_status_update() from public, anon, authenticated;
