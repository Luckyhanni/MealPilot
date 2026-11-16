create table if not exists public.mealpilot_data (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);
