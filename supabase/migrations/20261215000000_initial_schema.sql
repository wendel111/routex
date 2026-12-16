-- =============================================================================
-- ROUTEX — Esquema inicial do MVP v1.0 (req. 6 e 7)
--
-- Princípios:
--   * Dados isolados por usuário via RLS em TODAS as tabelas (req. 7).
--   * Histórico imutável: análises, viagens e paradas não possuem política de
--     UPDATE (req. 3.8). Só podem ser criadas, lidas e excluídas pelo dono.
--   * Exclusão da conta remove todos os dados em cascata (LGPD).
--   * Nenhum pedido duplicado entre viagens: trip_stops.order_id é único (req. 4.3.6).
--
-- Acréscimos ao modelo proposto no documento (marcados com [+]):
--   courier_settings.default_origin_address — "endereço de partida manual" (req. 3.9)
--   route_analyses.origin_source            — GPS ou manual (req. 2.2.6)
--   delivery_orders.address_number          — campo "Número" do cadastro (req. 3.3)
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Utilitários
-- -----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- 6.1 profiles
-- -----------------------------------------------------------------------------
create table public.profiles (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null unique references auth.users (id) on delete cascade,
  name        text check (char_length(name) <= 120),
  phone       text check (char_length(phone) <= 30),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 6.2 courier_settings
-- -----------------------------------------------------------------------------
create table public.courier_settings (
  id                     uuid primary key default gen_random_uuid(),
  user_id                uuid not null unique references auth.users (id) on delete cascade,
  vehicle_type           text not null default 'motorcycle'
                           check (vehicle_type in ('motorcycle')),
  max_orders_per_trip    integer not null default 3
                           check (max_orders_per_trip between 1 and 30),
  -- null = sem limite de carga configurado
  max_capacity_units     integer
                           check (max_capacity_units is null or max_capacity_units between 1 and 1000),
  preferred_navigation   text not null default 'google_maps'
                           check (preferred_navigation in ('google_maps', 'waze')),
  distance_unit          text not null default 'km'
                           check (distance_unit in ('km')),
  default_origin_address text check (char_length(default_origin_address) <= 300), -- [+]
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now()
);

create trigger courier_settings_set_updated_at
  before update on public.courier_settings
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 6.3 route_analyses
-- -----------------------------------------------------------------------------
create table public.route_analyses (
  id                     uuid primary key default gen_random_uuid(),
  user_id                uuid not null references auth.users (id) on delete cascade,
  origin_latitude        double precision not null check (origin_latitude between -90 and 90),
  origin_longitude       double precision not null check (origin_longitude between -180 and 180),
  origin_address         text,
  origin_source          text not null check (origin_source in ('gps', 'manual')), -- [+]
  total_orders           integer not null check (total_orders >= 0),
  total_trips            integer not null check (total_trips >= 0),
  total_distance_meters  integer not null default 0 check (total_distance_meters >= 0),
  total_duration_seconds integer not null default 0 check (total_duration_seconds >= 0),
  algorithm_version      text not null,
  status                 text not null
                           check (status in ('completed', 'partially_feasible', 'infeasible', 'failed')),
  created_at             timestamptz not null default now()
);

create index route_analyses_user_created_idx on public.route_analyses (user_id, created_at desc);

-- -----------------------------------------------------------------------------
-- 6.4 delivery_orders
-- -----------------------------------------------------------------------------
create table public.delivery_orders (
  id                 uuid primary key default gen_random_uuid(),
  analysis_id        uuid not null references public.route_analyses (id) on delete cascade,
  user_id            uuid not null references auth.users (id) on delete cascade,
  external_reference text check (char_length(external_reference) <= 60),
  address            text not null check (char_length(address) between 3 and 300),
  address_number     text check (char_length(address_number) <= 20), -- [+]
  complement         text check (char_length(complement) <= 120),
  neighborhood       text check (char_length(neighborhood) <= 120),
  city               text not null check (char_length(city) between 2 and 120),
  state              text not null check (state ~ '^[A-Z]{2}$'),
  postal_code        text check (postal_code ~ '^\d{5}-?\d{3}$'),
  latitude           double precision check (latitude between -90 and 90),
  longitude          double precision check (longitude between -180 and 180),
  deadline_at        timestamptz,
  available_at       timestamptz,
  capacity_units     integer not null default 1 check (capacity_units between 1 and 1000),
  notes              text check (char_length(notes) <= 500),
  validation_status  text not null default 'pending'
                       check (validation_status in ('pending', 'validated', 'ambiguous', 'not_found')),
  created_at         timestamptz not null default now(),

  -- Pedido validado precisa de coordenadas (req. 4.3.7)
  constraint delivery_orders_validated_has_coords
    check (validation_status <> 'validated' or (latitude is not null and longitude is not null)),
  constraint delivery_orders_window_consistent
    check (deadline_at is null or available_at is null or available_at <= deadline_at)
);

create index delivery_orders_analysis_idx on public.delivery_orders (analysis_id);
create index delivery_orders_user_idx on public.delivery_orders (user_id);

-- -----------------------------------------------------------------------------
-- 6.5 delivery_trips
-- -----------------------------------------------------------------------------
create table public.delivery_trips (
  id                     uuid primary key default gen_random_uuid(),
  analysis_id            uuid not null references public.route_analyses (id) on delete cascade,
  trip_number            integer not null check (trip_number >= 1),
  total_distance_meters  integer not null default 0 check (total_distance_meters >= 0),
  total_duration_seconds integer not null default 0 check (total_duration_seconds >= 0),
  feasibility_status     text not null check (feasibility_status in ('feasible', 'infeasible')),
  explanation            text,
  created_at             timestamptz not null default now(),
  unique (analysis_id, trip_number)
);

-- -----------------------------------------------------------------------------
-- 6.6 trip_stops
-- -----------------------------------------------------------------------------
create table public.trip_stops (
  id                   uuid primary key default gen_random_uuid(),
  trip_id              uuid not null references public.delivery_trips (id) on delete cascade,
  order_id             uuid not null unique references public.delivery_orders (id) on delete cascade,
  stop_sequence        integer not null check (stop_sequence >= 1),
  estimated_arrival_at timestamptz,
  leg_distance_meters  integer check (leg_distance_meters >= 0),
  leg_duration_seconds integer check (leg_duration_seconds >= 0),
  unique (trip_id, stop_sequence)
);

-- Uma parada só pode apontar para um pedido validado da MESMA análise da viagem.
create or replace function public.check_trip_stop_consistency()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_trip_analysis  uuid;
  v_order_analysis uuid;
  v_order_status   text;
begin
  select analysis_id into v_trip_analysis from public.delivery_trips where id = new.trip_id;
  select analysis_id, validation_status into v_order_analysis, v_order_status
    from public.delivery_orders where id = new.order_id;

  if v_trip_analysis is distinct from v_order_analysis then
    raise exception 'Pedido % não pertence à análise da viagem %', new.order_id, new.trip_id;
  end if;
  if v_order_status <> 'validated' then
    raise exception 'Pedido % não validado não pode compor uma viagem', new.order_id;
  end if;
  return new;
end;
$$;

create trigger trip_stops_consistency
  before insert or update on public.trip_stops
  for each row execute function public.check_trip_stop_consistency();

-- -----------------------------------------------------------------------------
-- Criação automática de perfil e configurações padrão no cadastro
-- -----------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (user_id, name)
    values (new.id, nullif(new.raw_user_meta_data ->> 'name', ''));
  insert into public.courier_settings (user_id) values (new.id);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- =============================================================================
-- Row Level Security
-- =============================================================================
alter table public.profiles         enable row level security;
alter table public.courier_settings enable row level security;
alter table public.route_analyses   enable row level security;
alter table public.delivery_orders  enable row level security;
alter table public.delivery_trips   enable row level security;
alter table public.trip_stops       enable row level security;

-- Visitantes não autenticados não acessam nenhuma tabela.
revoke all on public.profiles, public.courier_settings, public.route_analyses,
              public.delivery_orders, public.delivery_trips, public.trip_stops
  from anon;

-- profiles ------------------------------------------------------------------
create policy "profiles: ler o próprio" on public.profiles
  for select to authenticated using (user_id = (select auth.uid()));
create policy "profiles: atualizar o próprio" on public.profiles
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- courier_settings ----------------------------------------------------------
create policy "settings: ler as próprias" on public.courier_settings
  for select to authenticated using (user_id = (select auth.uid()));
create policy "settings: atualizar as próprias" on public.courier_settings
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- route_analyses (sem UPDATE: histórico imutável) ---------------------------
create policy "analyses: ler as próprias" on public.route_analyses
  for select to authenticated using (user_id = (select auth.uid()));
create policy "analyses: criar as próprias" on public.route_analyses
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "analyses: excluir as próprias" on public.route_analyses
  for delete to authenticated using (user_id = (select auth.uid()));

-- delivery_orders -----------------------------------------------------------
create policy "orders: ler os próprios" on public.delivery_orders
  for select to authenticated using (user_id = (select auth.uid()));
create policy "orders: criar em análise própria" on public.delivery_orders
  for insert to authenticated with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.route_analyses a
      where a.id = analysis_id and a.user_id = (select auth.uid())
    )
  );

-- delivery_trips ------------------------------------------------------------
create policy "trips: ler de análises próprias" on public.delivery_trips
  for select to authenticated using (
    exists (
      select 1 from public.route_analyses a
      where a.id = analysis_id and a.user_id = (select auth.uid())
    )
  );
create policy "trips: criar em análise própria" on public.delivery_trips
  for insert to authenticated with check (
    exists (
      select 1 from public.route_analyses a
      where a.id = analysis_id and a.user_id = (select auth.uid())
    )
  );

-- trip_stops ----------------------------------------------------------------
create policy "stops: ler de viagens próprias" on public.trip_stops
  for select to authenticated using (
    exists (
      select 1 from public.delivery_trips t
      join public.route_analyses a on a.id = t.analysis_id
      where t.id = trip_id and a.user_id = (select auth.uid())
    )
  );
create policy "stops: criar em viagem própria" on public.trip_stops
  for insert to authenticated with check (
    exists (
      select 1 from public.delivery_trips t
      join public.route_analyses a on a.id = t.analysis_id
      where t.id = trip_id and a.user_id = (select auth.uid())
    )
  );

create index delivery_trips_analysis_idx on public.delivery_trips (analysis_id);
create index trip_stops_trip_idx on public.trip_stops (trip_id);
