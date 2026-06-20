-- Folders & Links — Supabase schema
-- Run this in the Supabase dashboard: SQL Editor → New query → paste → Run.

-- Folders -------------------------------------------------------------------
create table if not exists public.folders (
  id            uuid primary key default gen_random_uuid(),
  name          text not null check (char_length(trim(name)) > 0),
  password_hash text,  -- bcrypt hash; null = folder is not protected
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- If the table already exists from an earlier run, add the column:
alter table public.folders add column if not exists password_hash text;

-- Links ---------------------------------------------------------------------
create table if not exists public.links (
  id          uuid primary key default gen_random_uuid(),
  folder_id   uuid not null references public.folders(id) on delete cascade,
  title       text not null check (char_length(trim(title)) > 0),
  url         text not null check (char_length(trim(url)) > 0),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists links_folder_id_idx on public.links(folder_id);

-- Keep updated_at fresh on every UPDATE -------------------------------------
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists folders_set_updated_at on public.folders;
create trigger folders_set_updated_at
  before update on public.folders
  for each row execute function public.set_updated_at();

drop trigger if exists links_set_updated_at on public.links;
create trigger links_set_updated_at
  before update on public.links
  for each row execute function public.set_updated_at();

-- Row Level Security --------------------------------------------------------
-- All DB access goes through Next.js route handlers using the service_role key,
-- which bypasses RLS. We still enable RLS so the tables aren't open to the
-- public anon key by default. No anon policies are added (deny by default).
alter table public.folders enable row level security;
alter table public.links   enable row level security;
