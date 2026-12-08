-- Этап 5: лимит распознаваний в день и атомарный импорт брони.

-- ===== дневной лимит вызовов parse-ticket =====
create table public.parse_usage (
  owner_id uuid not null references auth.users(id) on delete cascade,
  day date not null default current_date,
  count int not null default 0,
  primary key (owner_id, day)
);
alter table public.parse_usage enable row level security;
create policy parse_usage_read on public.parse_usage for select to authenticated
  using (owner_id = auth.uid());

-- Увеличивает счётчик; true — если лимит ещё не превышен.
create or replace function public.bump_parse_usage(max_per_day int) returns boolean
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if auth.uid() is null then return false; end if;
  insert into parse_usage (owner_id, day, count) values (auth.uid(), current_date, 1)
  on conflict (owner_id, day) do update set count = parse_usage.count + 1
  returning count into n;
  delete from parse_usage where owner_id = auth.uid() and day < current_date - 7;
  return n <= max_per_day;
end $$;
revoke all on function public.bump_parse_usage(int) from public, anon;
grant execute on function public.bump_parse_usage(int) to authenticated;

-- ===== импорт: документ + бронь + новые попутчики + рейсы одной транзакцией =====
-- p = {
--   document: {storage_path, original_name, sha256, parser, raw_json} | null,
--   booking: {pnr, ticket_numbers[], issuing_airline, booked_at},
--   new_companions: [{key, name, name_normalized}],
--   flights: [{action: 'new'|'merge', existing_id, input: {...}, companions: ['<uuid>' | 'new:<key>']}]
-- }
-- Возвращает id созданных/объединённых рейсов. RLS действует (security invoker).
create or replace function public.import_booking(p jsonb) returns uuid[]
language plpgsql security invoker set search_path = public as $$
declare
  doc_id uuid;
  bid uuid;
  fid uuid;
  cmap jsonb := '{}'::jsonb;
  c jsonb;
  f jsonb;
  i jsonb;
  ref text;
  ids uuid[] := '{}';
begin
  if auth.uid() is null then raise exception 'not authenticated' using errcode = '42501'; end if;

  if jsonb_typeof(p->'document') = 'object' then
    insert into documents (storage_path, original_name, sha256, parser, raw_json)
    values (
      p->'document'->>'storage_path', p->'document'->>'original_name',
      p->'document'->>'sha256', coalesce(p->'document'->>'parser', 'manual'),
      p->'document'->'raw_json'
    )
    on conflict (owner_id, sha256) do update set raw_json = excluded.raw_json
    returning id into doc_id;
  end if;

  insert into bookings (document_id, pnr, ticket_numbers, issuing_airline, booked_at)
  values (
    doc_id,
    nullif(p->'booking'->>'pnr', ''),
    coalesce(array(select jsonb_array_elements_text(p->'booking'->'ticket_numbers')), '{}'),
    nullif(p->'booking'->>'issuing_airline', ''),
    (nullif(p->'booking'->>'booked_at', ''))::timestamptz
  )
  returning id into bid;

  for c in select * from jsonb_array_elements(coalesce(p->'new_companions', '[]')) loop
    insert into companions (name, name_normalized)
    values (c->>'name', c->>'name_normalized')
    returning id into fid;
    cmap := cmap || jsonb_build_object(c->>'key', fid);
  end loop;

  for f in select * from jsonb_array_elements(coalesce(p->'flights', '[]')) loop
    i := f->'input';
    if f->>'action' = 'merge' then
      update flights set
        booking_id = coalesce(booking_id, bid),
        arr_local = coalesce(arr_local, (i->>'arr_local')::timestamp),
        arr_tz = coalesce(arr_tz, i->>'arr_tz'),
        duration_min = coalesce(duration_min, (i->>'duration_min')::int),
        operating_airline = coalesce(operating_airline, i->>'operating_airline'),
        operating_flight_no = coalesce(operating_flight_no, i->>'operating_flight_no'),
        fare_class = coalesce(fare_class, i->>'fare_class'),
        seat = coalesce(seat, i->>'seat'),
        aircraft = coalesce(aircraft, i->>'aircraft')
      where id = (f->>'existing_id')::uuid
      returning id into fid;
      if fid is null then raise exception 'flight not found' using errcode = 'P0002'; end if;
    else
      insert into flights (
        booking_id, dep_iata, arr_iata, dep_local, arr_local, dep_tz, arr_tz,
        marketing_airline, marketing_flight_no, operating_airline, operating_flight_no,
        cabin, fare_class, seat, aircraft, status, distance_km, duration_min, notes,
        miles_status, miles_amount, loyalty_program_id
      ) values (
        bid, i->>'dep_iata', i->>'arr_iata', (i->>'dep_local')::timestamp,
        (i->>'arr_local')::timestamp, i->>'dep_tz', i->>'arr_tz',
        i->>'marketing_airline', i->>'marketing_flight_no',
        i->>'operating_airline', i->>'operating_flight_no',
        coalesce(i->>'cabin', 'economy'), i->>'fare_class', i->>'seat', i->>'aircraft',
        coalesce(i->>'status', 'planned'), (i->>'distance_km')::int, (i->>'duration_min')::int,
        i->>'notes', coalesce(i->>'miles_status', 'none'), (i->>'miles_amount')::int,
        (i->>'loyalty_program_id')::uuid
      )
      returning id into fid;
    end if;
    ids := ids || fid;

    for ref in select * from jsonb_array_elements_text(coalesce(f->'companions', '[]')) loop
      insert into flight_companions (flight_id, companion_id)
      values (
        fid,
        case when ref like 'new:%' then (cmap->>substr(ref, 5))::uuid else ref::uuid end
      )
      on conflict do nothing;
    end loop;
  end loop;

  return ids;
end $$;
revoke all on function public.import_booking(jsonb) from public, anon;
grant execute on function public.import_booking(jsonb) to authenticated;
