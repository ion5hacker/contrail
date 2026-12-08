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
