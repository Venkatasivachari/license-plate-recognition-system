-- Add in-app, admin-approved password recovery.
-- Reset tokens are returned once to the requester and only their SHA-256
-- hashes are persisted. Passwords remain managed by Supabase Auth.

begin;

alter table public.password_reset_requests
  add column if not exists admin_response text,
  add column if not exists request_token_hash text,
  add column if not exists request_token_expires_at timestamptz,
  add column if not exists completed_at timestamptz,
  add column if not exists processing_at timestamptz;

create unique index if not exists idx_password_reset_requests_token_hash
  on public.password_reset_requests (request_token_hash)
  where request_token_hash is not null;

commit;
