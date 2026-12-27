create table if not exists public.ads (
  id uuid primary key default gen_random_uuid(),
  image_url text not null,
  link_url text not null check (link_url ~ '^https?://'),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.ads enable row level security;
drop policy if exists ads_read on public.ads;
create policy ads_read on public.ads for select using (active or public.has_perm('manage_settings'));
drop policy if exists ads_write on public.ads;
create policy ads_write on public.ads for all to authenticated using (public.has_perm('manage_settings')) with check (public.has_perm('manage_settings'));
grant select on public.ads to anon, authenticated;
grant insert, update, delete on public.ads to authenticated;
alter table public.ads add column if not exists name text not null default '';
alter table public.ads add column if not exists positions text[] not null default '{footer}';
alter table public.ads add column if not exists pages text not null default 'all';
alter table public.ads add column if not exists starts_on date;
alter table public.ads add column if not exists ends_on date;
