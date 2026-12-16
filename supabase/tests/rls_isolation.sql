-- =============================================================================
-- ROUTEX — Teste de isolamento entre usuários (RLS), req. 7
--
-- Cria dois usuários de teste (A e B), monta dados de A e tenta lê-los, alterá-los
-- e usá-los como B. Tudo roda dentro de um único bloco que termina com
-- RAISE EXCEPTION: o Postgres desfaz TUDO (usuários, perfis, análises), então
-- nada fica gravado no banco. A mensagem do erro final é o relatório.
--
-- Rodar:  npx supabase db query --remote --yes -f supabase/tests/rls_isolation.sql
-- Esperado: "RLS: N/N OK" (qualquer FALHA aparece listada).
-- =============================================================================
do $$
declare
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  an_a uuid; ord_a uuid; trip_a uuid;
  n int;
  ok int := 0;
  total int := 0;
  report text := '';

begin
  -- Usuários de teste (o trigger handle_new_user cria perfil + configurações)
  insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at)
  values
    (a, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
     'rls-teste-a@routex.invalid', '{"name":"Teste A"}', now(), now()),
    (b, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
     'rls-teste-b@routex.invalid', '{"name":"Teste B"}', now(), now());

  -- ---------------------------------------------------------------- como A
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);

  insert into public.route_analyses (user_id, origin_latitude, origin_longitude, origin_source,
                                     total_orders, total_trips, algorithm_version, status)
  values (a, -23.55, -46.63, 'gps', 1, 1, 'teste', 'completed') returning id into an_a;
  insert into public.delivery_orders (analysis_id, user_id, address, city, state, latitude, longitude, validation_status)
  values (an_a, a, 'Rua Teste', 'São Paulo', 'SP', -23.56, -46.64, 'validated') returning id into ord_a;
  insert into public.delivery_trips (analysis_id, trip_number, feasibility_status)
  values (an_a, 1, 'feasible') returning id into trip_a;
  insert into public.trip_stops (trip_id, order_id, stop_sequence) values (trip_a, ord_a, 1);

  total := total + 1;
  select count(*) into n from public.route_analyses;
  if n = 1 then ok := ok + 1; else report := report || ' | FALHA A vê própria análise (' || n || ')'; end if;

  total := total + 1;
  update public.route_analyses set status = 'failed' where id = an_a;
  get diagnostics n = row_count;
  if n = 0 then ok := ok + 1; else report := report || ' | FALHA A alterou análise (histórico deveria ser imutável)'; end if;

  -- ---------------------------------------------------------------- como B
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);

  total := total + 1;
  select count(*) into n from public.profiles;
  if n = 1 then ok := ok + 1; else report := report || ' | FALHA B vê ' || n || ' perfis (esperado 1)'; end if;

  total := total + 1;
  select count(*) into n from public.courier_settings;
  if n = 1 then ok := ok + 1; else report := report || ' | FALHA B vê ' || n || ' configurações (esperado 1)'; end if;

  total := total + 1;
  select (select count(*) from public.route_analyses) + (select count(*) from public.delivery_orders)
       + (select count(*) from public.delivery_trips) + (select count(*) from public.trip_stops) into n;
  if n = 0 then ok := ok + 1; else report := report || ' | FALHA B vê ' || n || ' registros de A'; end if;

  total := total + 1;
  update public.courier_settings set max_orders_per_trip = 9 where user_id = a;
  get diagnostics n = row_count;
  if n = 0 then ok := ok + 1; else report := report || ' | FALHA B alterou configurações de A'; end if;

  total := total + 1;
  update public.profiles set name = 'invasor' where user_id = a;
  get diagnostics n = row_count;
  if n = 0 then ok := ok + 1; else report := report || ' | FALHA B alterou perfil de A'; end if;

  total := total + 1;
  delete from public.route_analyses where id = an_a;
  get diagnostics n = row_count;
  if n = 0 then ok := ok + 1; else report := report || ' | FALHA B excluiu análise de A'; end if;

  total := total + 1;
  begin
    insert into public.route_analyses (user_id, origin_latitude, origin_longitude, origin_source,
                                       total_orders, total_trips, algorithm_version, status)
    values (a, 0, 0, 'gps', 0, 0, 'teste', 'completed');
    report := report || ' | FALHA B criou análise em nome de A';
  exception when insufficient_privilege then ok := ok + 1;
  end;

  total := total + 1;
  begin
    insert into public.delivery_orders (analysis_id, user_id, address, city, state)
    values (an_a, b, 'Rua Invasora', 'São Paulo', 'SP');
    report := report || ' | FALHA B criou pedido na análise de A';
  exception when insufficient_privilege then ok := ok + 1;
  end;

  total := total + 1;
  begin
    insert into public.delivery_trips (analysis_id, trip_number, feasibility_status)
    values (an_a, 2, 'feasible');
    report := report || ' | FALHA B criou viagem na análise de A';
  exception when insufficient_privilege then ok := ok + 1;
  end;

  total := total + 1;
  begin
    insert into public.trip_stops (trip_id, order_id, stop_sequence) values (trip_a, ord_a, 2);
    report := report || ' | FALHA B criou parada na viagem de A';
  exception when insufficient_privilege then ok := ok + 1;
  end;

  -- ---------------------------------------------------------------- de volta a A
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);

  total := total + 1;
  select count(*) into n from public.profiles where name = 'Teste A';
  if n = 1 then ok := ok + 1; else report := report || ' | FALHA perfil de A mudou ou sumiu'; end if;

  -- Desfaz tudo: nada deste teste fica no banco.
  raise exception 'RLS: %/% OK%', ok, total, report;
end;
$$;
