-- Contrail: схема, RLS, storage.

create extension if not exists pgcrypto;

-- ===== служебное =====
create or replace function public.set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- keepalive: дешёвый вызов через REST, доступен без входа
create or replace function public.ping() returns text
language sql stable as $$ select 'pong'::text $$;
grant execute on function public.ping() to anon, authenticated;

-- ===== profiles =====
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '',
  passport_name_latin text,
  locale text not null default 'ru' check (locale in ('ru','en','ja')),
  home_airport text,
  distance_unit text not null default 'km' check (distance_unit in ('km','mi')),
  ai_parsing_enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger profiles_updated before update on public.profiles
  for each row execute function public.set_updated_at();

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(split_part(new.email, '@', 1), ''))
  on conflict (id) do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ===== loyalty_programs =====
create table public.loyalty_programs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  airline_iata text,
  alliance text,
  claim_window_days int not null default 180 check (claim_window_days > 0),
  color text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index loyalty_programs_owner_idx on public.loyalty_programs (owner_id);
create trigger loyalty_programs_updated before update on public.loyalty_programs
  for each row execute function public.set_updated_at();

-- ===== companions =====
create table public.companions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  name_normalized text not null,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index companions_owner_name_idx on public.companions (owner_id, name_normalized);
create trigger companions_updated before update on public.companions
  for each row execute function public.set_updated_at();

-- ===== documents =====
create table public.documents (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  storage_path text not null,
  original_name text,
  sha256 text not null,
  parser text not null default 'manual' check (parser in ('ai','heuristic','manual')),
  raw_json jsonb,
  created_at timestamptz not null default now(),
  unique (owner_id, sha256)
);
create index documents_owner_idx on public.documents (owner_id);

-- ===== bookings =====
create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  document_id uuid references public.documents(id) on delete set null,
  pnr text,
  ticket_numbers text[] not null default '{}',
  issuing_airline text,
  booked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index bookings_owner_idx on public.bookings (owner_id);
create trigger bookings_updated before update on public.bookings
  for each row execute function public.set_updated_at();

-- ===== flights =====
create table public.flights (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  booking_id uuid references public.bookings(id) on delete set null,
  dep_iata text not null,
  arr_iata text not null,
  dep_local timestamp not null,
  arr_local timestamp,
  dep_tz text,
  arr_tz text,
  marketing_airline text not null,
  marketing_flight_no text not null,
  operating_airline text,
  operating_flight_no text,
  cabin text not null default 'economy' check (cabin in ('economy','premium','business','first')),
  fare_class text,
  seat text,
  aircraft text,
  status text not null default 'planned' check (status in ('planned','flown','cancelled')),
  distance_km int,
  duration_min int,
  notes text,
  miles_status text not null default 'none' check (miles_status in ('none','not_claimed','claimed','credited')),
  miles_amount int,
  loyalty_program_id uuid references public.loyalty_programs(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index flights_owner_dep_idx on public.flights (owner_id, dep_local);
-- защита от дублей (приведение timestamp→date неизменяемо)
create unique index flights_dedup_idx
  on public.flights (owner_id, (dep_local::date), marketing_airline, marketing_flight_no);
create trigger flights_updated before update on public.flights
  for each row execute function public.set_updated_at();

-- ===== flight_companions =====
create table public.flight_companions (
  flight_id uuid not null references public.flights(id) on delete cascade,
  companion_id uuid not null references public.companions(id) on delete cascade,
  primary key (flight_id, companion_id)
);
create index flight_companions_companion_idx on public.flight_companions (companion_id);

-- ===== RLS =====
alter table public.profiles enable row level security;
alter table public.loyalty_programs enable row level security;
alter table public.companions enable row level security;
alter table public.documents enable row level security;
alter table public.bookings enable row level security;
alter table public.flights enable row level security;
alter table public.flight_companions enable row level security;

create policy profiles_own on public.profiles for all to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

create policy loyalty_own on public.loyalty_programs for all to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy companions_own on public.companions for all to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy documents_own on public.documents for all to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy bookings_own on public.bookings for all to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy flights_own on public.flights for all to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());

-- связка: оба конца должны принадлежать пользователю
create policy flight_companions_own on public.flight_companions for all to authenticated
  using (
    exists (select 1 from public.flights f where f.id = flight_id and f.owner_id = auth.uid())
    and exists (select 1 from public.companions c where c.id = companion_id and c.owner_id = auth.uid())
  )
  with check (
    exists (select 1 from public.flights f where f.id = flight_id and f.owner_id = auth.uid())
    and exists (select 1 from public.companions c where c.id = companion_id and c.owner_id = auth.uid())
  );

-- ===== Storage: приватный бакет tickets, путь {user_id}/{sha256}.pdf =====
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('tickets', 'tickets', false, 20971520, array['application/pdf'])
on conflict (id) do nothing;

create policy tickets_select on storage.objects for select to authenticated
  using (bucket_id = 'tickets' and (storage.foldername(name))[1] = auth.uid()::text);
create policy tickets_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'tickets' and (storage.foldername(name))[1] = auth.uid()::text);
create policy tickets_update on storage.objects for update to authenticated
  using (bucket_id = 'tickets' and (storage.foldername(name))[1] = auth.uid()::text);
create policy tickets_delete on storage.objects for delete to authenticated
  using (bucket_id = 'tickets' and (storage.foldername(name))[1] = auth.uid()::text);
