-- ============================================================================
-- Upstream — Usina Buriti (Pedra Agroindustrial S/A)
-- Schema PostgreSQL para Supabase (Auth + Database + Realtime)
-- Execute este script no SQL Editor do seu projeto Supabase.
-- ============================================================================

-- 1. Perfis de usuários (vinculados ao auth.users do Supabase)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('driver', 'owner', 'manager')),
  full_name text not null,
  username text unique,
  email text,
  fleet text,
  shift_start text default '06:00',
  shift_end text default '14:00',
  assigned_at timestamptz default now(),
  created_at timestamptz default now()
);

-- 2. Viagens, Fila do Pátio e Descargas
create table if not exists public.yard_trips (
  id uuid primary key default gen_random_uuid(),
  driver_id uuid references public.profiles(id) on delete set null,
  driver_name text not null,
  fleet text not null,
  harvest_front text not null,
  weight_tons numeric(10, 2) not null default 0,
  notes text default '',
  status text not null default 'queued' check (status in ('queued', 'unloading', 'completed')),
  arrived_at timestamptz not null default now(),
  unloading_started_at timestamptz,
  unloading_finished_at timestamptz,
  duration_ms bigint,
  created_at timestamptz not null default now()
);

create index if not exists idx_yard_trips_status on public.yard_trips(status);
create index if not exists idx_yard_trips_fleet on public.yard_trips(fleet);
create index if not exists idx_yard_trips_arrived on public.yard_trips(arrived_at desc);

-- 3. Fila da Análise (Sonda / Laboratório — 1 a 5 análises)
create table if not exists public.analysis_queue (
  id uuid primary key default gen_random_uuid(),
  fleet text not null,
  analyses_count int not null check (analyses_count between 1 and 5),
  status text not null default 'queued' check (status in ('queued', 'active', 'completed')),
  added_at timestamptz not null default now(),
  picked_at timestamptz,
  completed_at timestamptz
);

create index if not exists idx_analysis_queue_status on public.analysis_queue(status);

-- ============================================================================
-- Row Level Security (RLS)
-- ============================================================================
alter table public.profiles enable row level security;
alter table public.yard_trips enable row level security;
alter table public.analysis_queue enable row level security;

-- Perfis: usuário autenticado lê e atualiza o próprio perfil; gerentes e proprietários leem motoristas
create policy "profiles_select_authenticated"
  on public.profiles for select
  to authenticated
  using (true);

create policy "profiles_insert_self"
  on public.profiles for insert
  to authenticated
  with check (auth.uid() = id);

create policy "profiles_update_self"
  on public.profiles for update
  to authenticated
  using (auth.uid() = id);

-- Yard Trips: leitura e escrita para usuários autenticados (motoristas, proprietários e gerência)
create policy "yard_trips_select_authenticated"
  on public.yard_trips for select
  to authenticated
  using (true);

create policy "yard_trips_insert_authenticated"
  on public.yard_trips for insert
  to authenticated
  with check (true);

create policy "yard_trips_update_authenticated"
  on public.yard_trips for update
  to authenticated
  using (true);

create policy "yard_trips_delete_authenticated"
  on public.yard_trips for delete
  to authenticated
  using (true);

-- Analysis Queue: leitura e escrita para usuários autenticados
create policy "analysis_queue_select_authenticated"
  on public.analysis_queue for select
  to authenticated
  using (true);

create policy "analysis_queue_insert_authenticated"
  on public.analysis_queue for insert
  to authenticated
  with check (true);

create policy "analysis_queue_update_authenticated"
  on public.analysis_queue for update
  to authenticated
  using (true);

create policy "analysis_queue_delete_authenticated"
  on public.analysis_queue for delete
  to authenticated
  using (true);

-- ============================================================================
-- Habilitar Supabase Realtime para atualizações ao vivo entre telas
-- ============================================================================
alter publication supabase_realtime add table public.profiles;
alter publication supabase_realtime add table public.yard_trips;
alter publication supabase_realtime add table public.analysis_queue;
