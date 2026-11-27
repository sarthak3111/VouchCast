-- VouchCast Supabase schema reference
create table if not exists public.verifications (
  id uuid primary key default gen_random_uuid(),
  url text not null,
  claim text not null,
  verdict text not null check (verdict in ('TRUE', 'MISLEADING', 'FALSE')),
  confidence integer not null check (confidence >= 0 and confidence <= 100),
  summary text not null,
  audio_base64 text not null,
  report_hash text not null,
  tx_signature text not null unique,
  wallet_address text not null,
  created_at timestamptz not null default now()
);

alter table public.verifications enable row level security;

create policy "Public read verifications"
  on public.verifications for select
  using (true);

create policy "Public insert verifications"
  on public.verifications for insert
  with check (true);
