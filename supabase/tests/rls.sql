-- Тест RLS: два пользователя, второй не видит и не меняет чужое.
-- Выполняется CI под суперпользователем; падает исключением при нарушении.
begin;

insert into auth.users (id, email, instance_id, aud, role)
values ('00000000-0000-0000-0000-0000000000a1', 'a@test.local', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated'),
       ('00000000-0000-0000-0000-0000000000b2', 'b@test.local', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated');

do $$
begin
  if (select count(*) from public.profiles where id in
      ('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000b2')) <> 2 then
    raise exception 'profiles trigger did not create rows';
  end if;
end $$;

-- пользователь A создаёт данные
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);

insert into public.flights (dep_iata, arr_iata, dep_local, marketing_airline, marketing_flight_no)
values ('NRT', 'SVO', '2026-12-08 10:00', 'JL', '441');
insert into public.companions (name, name_normalized) values ('Test', 'test');

do $$
begin
  if (select count(*) from public.flights) <> 1 then raise exception 'A must see own flight'; end if;
end $$;

-- дубль запрещён
do $$
begin
  begin
    insert into public.flights (dep_iata, arr_iata, dep_local, marketing_airline, marketing_flight_no)
    values ('NRT', 'SVO', '2026-12-08 22:00', 'JL', '441');
    raise exception 'duplicate flight was allowed';
  exception when unique_violation then null;
  end;
end $$;

-- пользователь B ничего не видит и не может писать от имени A
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}', true);

do $$
declare n int;
begin
  if (select count(*) from public.flights) <> 0 then raise exception 'B sees A flights'; end if;
  if (select count(*) from public.companions) <> 0 then raise exception 'B sees A companions'; end if;
  if (select count(*) from public.profiles) <> 1 then raise exception 'B must see only own profile'; end if;

  update public.flights set notes = 'hack';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'B updated A flights'; end if;

  delete from public.flights;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'B deleted A flights'; end if;

  begin
    insert into public.flights (owner_id, dep_iata, arr_iata, dep_local, marketing_airline, marketing_flight_no)
    values ('00000000-0000-0000-0000-0000000000a1', 'A', 'B', now(), 'XX', '1');
    raise exception 'B inserted row owned by A';
  exception when insufficient_privilege then null;
  end;
end $$;

-- импорт брони (этап 5): A импортирует, B не может объединить с рейсом A
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
do $$
declare ids uuid[];
begin
  ids := public.import_booking('{
    "document": {"storage_path": "x/abc.pdf", "original_name": "t.pdf", "sha256": "abc", "parser": "heuristic"},
    "booking": {"pnr": "ABC123", "ticket_numbers": ["5551234567890"], "issuing_airline": "SU"},
    "new_companions": [{"key": "0", "name": "Anna", "name_normalized": "anna"}],
    "flights": [{"action": "new", "input": {"dep_iata": "SVO", "arr_iata": "LED",
      "dep_local": "2027-01-02T10:00:00", "marketing_airline": "SU", "marketing_flight_no": "10"},
      "companions": ["new:0"]}]
  }'::jsonb);
  if array_length(ids, 1) <> 1 then raise exception 'import_booking returned %', ids; end if;
  if (select count(*) from public.flight_companions) <> 1 then raise exception 'companion not linked'; end if;
  if (select count(*) from public.bookings where pnr = 'ABC123') <> 1 then raise exception 'no booking'; end if;
  if not public.bump_parse_usage(1) then raise exception 'limit: first call must pass'; end if;
  if public.bump_parse_usage(1) then raise exception 'limit: second call must fail'; end if;
end $$;
select set_config('test.fid', (select id::text from public.flights where marketing_flight_no = '10'), true);

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}', true);
do $$
declare fid uuid := current_setting('test.fid')::uuid;
begin
  begin
    perform public.import_booking(jsonb_build_object('booking', '{}'::jsonb, 'flights',
      jsonb_build_array(jsonb_build_object('action', 'merge', 'existing_id', fid, 'input', '{}'::jsonb))));
    raise exception 'B merged into A flight';
  exception when no_data_found then null;
  end;
end $$;

-- anon ничего не видит
reset role;
set local role anon;
do $$
begin
  if (select count(*) from public.flights) <> 0 then raise exception 'anon can read flights'; end if;
  if public.ping() <> 'pong' then raise exception 'ping failed'; end if;
end $$;

rollback;
select 'RLS OK' as result;
