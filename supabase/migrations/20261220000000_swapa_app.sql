-- Swapa: members swap the use of their own serviced, fuelled and insured cars.
-- Run once on the Supabase project (SQL editor, or `supabase db push`).
--
-- Rules live here, not in the browser:
--   * row-level security decides who can read which rows;
--   * members change only a few columns directly (see the column grants);
--   * everything with a rule attached (requesting, answering, handover checks,
--     team checks) goes through a security-definer function that checks it.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.profiles (
  id                 uuid primary key references auth.users (id) on delete cascade,
  full_name          text not null default '' check (char_length(full_name) <= 80),
  phone              text check (phone is null or phone ~ '^(\+?256|0)7[0-9]{8}$'),
  town               text check (char_length(town) <= 80),
  rules_accepted_at  timestamptz,
  is_team            boolean not null default false,
  permit_checked     boolean not null default false,
  membership_status  text not null default 'pending'
                     check (membership_status in ('pending', 'active', 'lapsed')),
  membership_until   date,
  created_at         timestamptz not null default now()
);

create table public.cars (
  id               uuid primary key default gen_random_uuid(),
  owner_id         uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  make             text not null check (char_length(make) between 1 and 40),
  model            text not null check (char_length(model) between 1 and 40),
  year             int  not null check (year between 1980 and 2035),
  plate            text not null check (char_length(plate) between 3 and 12),
  body             text not null check (body in ('Saloon','Wagon','Hatchback','SUV','Pickup','Minivan','Van')),
  paint            text not null default 'White' check (char_length(paint) <= 30),
  gear             text not null check (gear in ('Automatic','Manual')),
  fuel             text not null check (fuel in ('Petrol','Diesel','Hybrid','Electric')),
  seats            int  not null check (seats between 2 and 30),
  km               int  not null check (km >= 0),
  town             text not null check (char_length(town) between 1 and 80),
  description      text check (char_length(description) <= 300),
  tag              text check (char_length(tag) <= 24),
  photo_path       text,
  insurance_cover  text check (insurance_cover in ('Comprehensive','Third party')),
  insurance_until  date,
  -- set by the Swapa team only
  premium          boolean not null default false,
  status           text not null default 'pending' check (status in ('pending','active','paused','rejected')),
  insured          boolean not null default false,
  last_service_at  date,
  last_service_km  int,
  created_at       timestamptz not null default now()
);
create unique index cars_plate_key on public.cars (upper(replace(plate, ' ', '')));
create index cars_owner_idx on public.cars (owner_id);

create table public.service_checks (
  id          uuid primary key default gen_random_uuid(),
  car_id      uuid not null references public.cars (id) on delete cascade,
  checked_by  uuid not null references public.profiles (id),
  km          int  not null check (km >= 0),
  items       jsonb not null,
  passed      boolean not null,
  notes       text check (char_length(notes) <= 500),
  created_at  timestamptz not null default now()
);
create index service_checks_car_idx on public.service_checks (car_id);

-- A phone number or email address in a message or request.
create function public.has_contact_details(t text) returns boolean
language sql immutable as $$
  select coalesce(t, '') ~* '(\+?256|(^|[^0-9])0)[ -]?7[0-9]{2}[ -]?[0-9]{3}[ -]?[0-9]{3}([^0-9]|$)'
      or coalesce(t, '') ~* '[a-z0-9._%+-]+@[a-z0-9-]+\.[a-z.]+'
$$;

create table public.swaps (
  id                uuid primary key default gen_random_uuid(),
  requester_id      uuid not null references public.profiles (id),
  requester_car_id  uuid not null references public.cars (id),
  owner_id          uuid not null references public.profiles (id),
  owner_car_id      uuid not null references public.cars (id),
  start_date        date not null,
  end_date          date not null,
  message           text check (char_length(message) <= 500 and not public.has_contact_details(message)),
  -- daily rate each side pays for the car they receive, fixed when requested (UGX)
  requester_rate    int not null,
  owner_rate        int not null,
  status            text not null default 'requested'
                    check (status in ('requested','accepted','in_progress','completed','declined','cancelled')),
  created_at        timestamptz not null default now(),
  responded_at      timestamptz,
  completed_at      timestamptz,
  check (end_date >= start_date),
  check (requester_id <> owner_id)
);
create index swaps_requester_idx on public.swaps (requester_id);
create index swaps_owner_idx on public.swaps (owner_id);

create table public.handover_checks (
  id           uuid primary key default gen_random_uuid(),
  swap_id      uuid not null references public.swaps (id) on delete cascade,
  car_id       uuid not null references public.cars (id),
  stage        text not null check (stage in ('pickup','return')),
  recorded_by  uuid not null references public.profiles (id),
  fuel         int  not null check (fuel between 0 and 100),
  km           int  not null check (km >= 0),
  items        jsonb not null default '{}',
  notes        text check (char_length(notes) <= 500),
  photos       text[] not null default '{}',
  flags        text[] not null default '{}',
  created_at   timestamptz not null default now(),
  unique (swap_id, car_id, stage)
);

create table public.messages (
  id          uuid primary key default gen_random_uuid(),
  swap_id     uuid not null references public.swaps (id) on delete cascade,
  sender_id   uuid not null default auth.uid() references public.profiles (id),
  body        text not null check (char_length(body) between 1 and 1000 and not public.has_contact_details(body)),
  created_at  timestamptz not null default now()
);
create index messages_swap_idx on public.messages (swap_id, created_at);

-- Early sign-up list. Already exists on the live project; created here for new ones.
create table if not exists public.swapa_signups (
  id          bigint generated always as identity primary key,
  created_at  timestamptz not null default now(),
  kind        text not null,
  name        text not null,
  phone       text not null,
  email       text,
  town        text not null,
  details     jsonb not null default '{}',
  consent     boolean not null default false,
  source      text
);

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

create function public.is_team() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select is_team from profiles where id = auth.uid()), false)
$$;

-- Permit checked, membership paid and current, rules accepted.
create function public.member_can_swap(p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((
    select permit_checked
       and membership_status = 'active'
       and (membership_until is null or membership_until >= current_date)
       and rules_accepted_at is not null
    from profiles where id = p_user), false)
$$;

-- Inspected, listed, insured, and serviced in the last 90 days or 5,000 km.
create function public.car_ready(c public.cars) returns boolean
language sql stable as $$
  select c.status = 'active'
     and c.insured
     and (c.insurance_until is null or c.insurance_until >= current_date)
     and c.last_service_at is not null
     and c.last_service_at >= current_date - 90
     and c.km - coalesce(c.last_service_km, c.km) <= 5000
$$;

-- Daily rate of a car, by class (UGX).
create function public.car_rate(c public.cars) returns int
language sql immutable as $$
  select case when c.premium then 300000
              when c.body in ('Saloon','Hatchback','Wagon') then 75000
              else 150000 end
$$;

create function public.first_name(p_user uuid) returns text
language sql stable security definer set search_path = public as $$
  select coalesce(nullif(split_part(trim(full_name), ' ', 1), ''), 'Member') from profiles where id = p_user
$$;

create function public.is_swap_participant(p_swap uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from swaps where id = p_swap and auth.uid() in (requester_id, owner_id))
$$;

-- For storage paths: "<swap id>/<file>".
create function public.is_swap_participant_path(p_folder text) returns boolean
language plpgsql stable security definer set search_path = public as $$
begin
  return public.is_swap_participant(p_folder::uuid);
exception when invalid_text_representation then
  return false;
end $$;

create function public.car_busy(p_car uuid, p_from date, p_to date, p_ignore uuid default null) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from swaps
    where p_car in (requester_car_id, owner_car_id)
      and status in ('accepted','in_progress')
      and id is distinct from p_ignore
      and start_date <= p_to and end_date >= p_from)
$$;

create function public.completed_swaps(p_user uuid) returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from swaps where status = 'completed' and p_user in (requester_id, owner_id)
$$;

-- New sign-ins get a profile.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, full_name)
  values (new.id, left(coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', ''), 80))
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- An owner changing what was inspected sends the car back to the team.
create function public.car_owner_edit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if is_team() then return new; end if;
  if (new.make, new.model, new.year, new.plate, new.body, new.seats)
     is distinct from (old.make, old.model, old.year, old.plate, old.body, old.seats)
     and old.status in ('active','paused','rejected') then
    new.status := 'pending';
  end if;
  if (new.insurance_cover, new.insurance_until) is distinct from (old.insurance_cover, old.insurance_until) then
    new.insured := false;
  end if;
  if new.km < old.km then
    raise exception 'The odometer can''t go down (it was % km).', old.km;
  end if;
  return new;
end $$;

create trigger cars_owner_edit before update on public.cars
  for each row execute function public.car_owner_edit();

-- ---------------------------------------------------------------------------
-- Row-level security and grants
-- ---------------------------------------------------------------------------

alter table public.profiles        enable row level security;
alter table public.cars            enable row level security;
alter table public.service_checks  enable row level security;
alter table public.swaps           enable row level security;
alter table public.handover_checks enable row level security;
alter table public.messages        enable row level security;
alter table public.swapa_signups   enable row level security;

revoke all on public.profiles, public.cars, public.service_checks, public.swaps,
              public.handover_checks, public.messages, public.swapa_signups
  from anon, authenticated;

grant select on public.profiles, public.cars, public.service_checks, public.swaps,
                public.handover_checks, public.messages
  to authenticated;
grant update (full_name, phone, town, rules_accepted_at) on public.profiles to authenticated;
grant insert (make, model, year, plate, body, paint, gear, fuel, seats, km, town, description, tag,
              photo_path, insurance_cover, insurance_until)
  on public.cars to authenticated;
grant update (make, model, year, plate, body, paint, gear, fuel, seats, km, town, description, tag,
              photo_path, insurance_cover, insurance_until)
  on public.cars to authenticated;
grant insert (swap_id, body) on public.messages to authenticated;
grant insert (kind, name, phone, email, town, details, consent, source) on public.swapa_signups to anon, authenticated;
grant select on public.swapa_signups to authenticated;

create policy "own profile or team" on public.profiles for select
  using (id = auth.uid() or public.is_team());
create policy "update own profile" on public.profiles for update
  using (id = auth.uid()) with check (id = auth.uid());

create policy "own cars or team" on public.cars for select
  using (owner_id = auth.uid() or public.is_team());
create policy "add own cars" on public.cars for insert
  with check (owner_id = auth.uid());
create policy "edit own cars" on public.cars for update
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());

create policy "car owner or team" on public.service_checks for select
  using (public.is_team() or exists (select 1 from public.cars c where c.id = car_id and c.owner_id = auth.uid()));

create policy "participants or team" on public.swaps for select
  using (auth.uid() in (requester_id, owner_id) or public.is_team());

create policy "participants or team" on public.handover_checks for select
  using (public.is_swap_participant(swap_id) or public.is_team());

create policy "participants or team" on public.messages for select
  using (public.is_swap_participant(swap_id) or public.is_team());
create policy "participants send" on public.messages for insert
  with check (
    sender_id = auth.uid()
    and exists (select 1 from public.swaps s
                where s.id = swap_id and auth.uid() in (s.requester_id, s.owner_id)
                  and s.status in ('requested','accepted','in_progress')));

do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'swapa_signups' and cmd = 'INSERT') then
    create policy "anyone can sign up" on public.swapa_signups for insert to anon, authenticated
      with check (consent and kind in ('member','garage'));
  end if;
end $$;
create policy "team reads sign-ups" on public.swapa_signups for select to authenticated
  using (public.is_team());

-- ---------------------------------------------------------------------------
-- Member functions
-- ---------------------------------------------------------------------------

-- Cars members can request for the given dates. Owners' names only for signed-in members.
create function public.market(p_from date default current_date + 1, p_to date default current_date + 2)
returns table (
  id uuid, make text, model text, year int, body text, paint text, gear text, fuel text,
  seats int, km int, town text, description text, tag text, premium boolean, photo_path text,
  cover text, last_service_at date, rate int, owner_first text, owner_swaps int, mine boolean, busy boolean)
language sql stable security definer set search_path = public as $$
  select c.id, c.make, c.model, c.year, c.body, c.paint, c.gear, c.fuel, c.seats, c.km, c.town,
         c.description, c.tag, c.premium, c.photo_path, c.insurance_cover, c.last_service_at,
         car_rate(c),
         case when auth.uid() is null then null else first_name(c.owner_id) end,
         completed_swaps(c.owner_id),
         c.owner_id = auth.uid(),
         car_busy(c.id, p_from, p_to)
  from cars c
  where car_ready(c) and member_can_swap(c.owner_id)
  order by car_busy(c.id, p_from, p_to), c.created_at desc
$$;

-- One swap as the viewer sees it. Plates show once a swap is confirmed.
create function public.swap_json(s public.swaps, p_viewer uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', s.id, 'status', s.status, 'start', s.start_date, 'end', s.end_date,
    'message', s.message, 'created_at', s.created_at,
    'i_am_owner', s.owner_id = p_viewer,
    'requester_id', s.requester_id, 'owner_id', s.owner_id,
    'requester_first', first_name(s.requester_id), 'owner_first', first_name(s.owner_id),
    'requester_rate', s.requester_rate, 'owner_rate', s.owner_rate,
    'cars', jsonb_build_object(
      'requester', (select jsonb_build_object('id', c.id, 'name', c.make || ' ' || c.model, 'body', c.body,
                     'paint', c.paint, 'photo_path', c.photo_path, 'year', c.year,
                     'plate', case when s.status in ('accepted','in_progress','completed') or is_team() then c.plate end)
                    from cars c where c.id = s.requester_car_id),
      'owner', (select jsonb_build_object('id', c.id, 'name', c.make || ' ' || c.model, 'body', c.body,
                     'paint', c.paint, 'photo_path', c.photo_path, 'year', c.year,
                     'plate', case when s.status in ('accepted','in_progress','completed') or is_team() then c.plate end)
                from cars c where c.id = s.owner_car_id)),
    'checks', coalesce((select jsonb_agg(jsonb_build_object('car_id', h.car_id, 'stage', h.stage, 'fuel', h.fuel,
                          'km', h.km, 'notes', h.notes, 'photos', h.photos, 'flags', h.flags,
                          'at', h.created_at) order by h.created_at)
                        from handover_checks h where h.swap_id = s.id), '[]'),
    'messages', (select count(*) from messages m where m.swap_id = s.id))
$$;

create function public.my_swaps() returns setof jsonb
language sql stable security definer set search_path = public as $$
  select swap_json(s, auth.uid()) from swaps s
  where auth.uid() in (s.requester_id, s.owner_id)
  order by s.start_date desc, s.created_at desc
$$;

create function public.request_swap(p_car uuid, p_my_car uuid, p_from date, p_to date, p_message text default null)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  theirs cars;
  mine cars;
  new_id uuid;
begin
  if me is null then raise exception 'Please sign in first.'; end if;
  if not member_can_swap(me) then
    raise exception 'Your membership must be active, your permit checked and the rules accepted before you can swap.';
  end if;
  if p_from < current_date then raise exception 'The swap can''t start in the past.'; end if;
  if p_to < p_from then raise exception 'The return date must be on or after the pick-up date.'; end if;
  if p_to - p_from > 30 then raise exception 'A swap can last at most 31 days.'; end if;
  if has_contact_details(p_message) then
    raise exception 'Keep phone numbers and email addresses out of your message.';
  end if;

  -- lock both cars, in a fixed order, so two requests can't both pass the busy check
  perform 1 from cars where id in (p_car, p_my_car) order by id for update;
  select * into theirs from cars where id = p_car;
  select * into mine from cars where id = p_my_car;

  if mine.id is null or mine.owner_id <> me then raise exception 'Choose one of your own cars to offer.'; end if;
  if theirs.id is null or not car_ready(theirs) or not member_can_swap(theirs.owner_id) then
    raise exception 'That car isn''t available for swaps right now.';
  end if;
  if theirs.owner_id = me then raise exception 'You can''t swap with your own car.'; end if;
  if not car_ready(mine) then
    raise exception 'Your car needs to be approved, insured and serviced before you can offer it.';
  end if;
  if car_busy(theirs.id, p_from, p_to) then raise exception 'That car is already booked for those dates.'; end if;
  if car_busy(mine.id, p_from, p_to) then raise exception 'Your car is already booked for those dates.'; end if;

  insert into swaps (requester_id, requester_car_id, owner_id, owner_car_id, start_date, end_date,
                     message, requester_rate, owner_rate)
  values (me, mine.id, theirs.owner_id, theirs.id, p_from, p_to,
          nullif(trim(p_message), ''), car_rate(theirs), car_rate(mine))
  returning id into new_id;
  return new_id;
end $$;

create function public.respond_swap(p_swap uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = public as $$
declare s swaps;
begin
  select * into s from swaps where id = p_swap for update;
  if s.id is null or s.owner_id <> auth.uid() then raise exception 'Only the car''s owner can answer this request.'; end if;
  if s.status <> 'requested' then raise exception 'This request has already been answered.'; end if;

  if p_accept then
    perform 1 from cars where id in (s.requester_car_id, s.owner_car_id) order by id for update;
    if car_busy(s.owner_car_id, s.start_date, s.end_date, s.id)
       or car_busy(s.requester_car_id, s.start_date, s.end_date, s.id) then
      raise exception 'One of the cars has been booked for those dates since this request was sent.';
    end if;
    if not exists (select 1 from cars c where c.id = s.requester_car_id and car_ready(c))
       or not exists (select 1 from cars c where c.id = s.owner_car_id and car_ready(c))
       or not member_can_swap(s.requester_id) or not member_can_swap(s.owner_id) then
      raise exception 'One of the cars or members can''t swap right now. Ask the Swapa team.';
    end if;
  end if;

  update swaps set status = case when p_accept then 'accepted' else 'declined' end, responded_at = now()
  where id = s.id;
end $$;

create function public.cancel_swap(p_swap uuid) returns void
language plpgsql security definer set search_path = public as $$
declare s swaps;
begin
  select * into s from swaps where id = p_swap for update;
  if s.id is null or auth.uid() not in (s.requester_id, s.owner_id) then raise exception 'Swap not found.'; end if;
  if s.status not in ('requested','accepted') then
    raise exception 'Only a swap that hasn''t started can be cancelled.';
  end if;
  update swaps set status = 'cancelled' where id = s.id;
end $$;

-- Pick-up: whoever receives the car checks it. Return: its owner checks it back in.
create function public.record_check(p_swap uuid, p_car uuid, p_stage text, p_fuel int, p_km int,
                                    p_items jsonb default '{}', p_notes text default null,
                                    p_photos text[] default '{}')
returns text[]
language plpgsql security definer set search_path = public as $$
declare
  s swaps;
  receiver uuid;
  car_owner uuid;
  pick handover_checks;
  out_flags text[] := '{}';
begin
  select * into s from swaps where id = p_swap for update;
  if s.id is null or auth.uid() not in (s.requester_id, s.owner_id) then raise exception 'Swap not found.'; end if;
  if p_car = s.owner_car_id then receiver := s.requester_id; car_owner := s.owner_id;
  elsif p_car = s.requester_car_id then receiver := s.owner_id; car_owner := s.requester_id;
  else raise exception 'That car isn''t part of this swap.';
  end if;
  if p_fuel is null or p_fuel not between 0 and 100 then raise exception 'Fuel must be between 0 and 100%%.'; end if;
  if p_km is null or p_km < 0 then raise exception 'Enter the odometer reading.'; end if;

  if p_stage = 'pickup' then
    if auth.uid() <> receiver then raise exception 'The member receiving the car does its pick-up check.'; end if;
    if s.status not in ('accepted','in_progress') then raise exception 'The swap must be confirmed first.'; end if;
    if current_date < s.start_date then raise exception 'Pick-up checks open on the first day of the swap.'; end if;
    if p_fuel < 75 then out_flags := array_append(out_flags, format('handed over at %s%%, under the 75%% standard', p_fuel)); end if;
  elsif p_stage = 'return' then
    if auth.uid() <> car_owner then raise exception 'The car''s owner does its return check.'; end if;
    select * into pick from handover_checks where swap_id = s.id and car_id = p_car and stage = 'pickup';
    if pick.id is null then raise exception 'This car has no pick-up check yet.'; end if;
    if p_km < pick.km then
      raise exception 'The odometer read % km at pick-up, so it can''t be lower now.', pick.km;
    end if;
    if p_fuel < pick.fuel then
      out_flags := array_append(out_flags, format('returned at %s%%, less than the %s%% it left with', p_fuel, pick.fuel));
    end if;
    if current_date > s.end_date then
      out_flags := array_append(out_flags, format('returned %s day(s) late', current_date - s.end_date));
    end if;
  else
    raise exception 'Unknown check.';
  end if;

  if exists (select 1 from handover_checks where swap_id = s.id and car_id = p_car and stage = p_stage) then
    raise exception 'This check has already been recorded.';
  end if;

  insert into handover_checks (swap_id, car_id, stage, recorded_by, fuel, km, items, notes, photos, flags)
  values (s.id, p_car, p_stage, auth.uid(), p_fuel, p_km, coalesce(p_items, '{}'),
          nullif(trim(p_notes), ''), coalesce(p_photos, '{}'), out_flags);

  update cars set km = greatest(km, p_km) where id = p_car;

  if p_stage = 'pickup' and s.status = 'accepted' then
    update swaps set status = 'in_progress' where id = s.id;
  end if;
  if (select count(*) from handover_checks where swap_id = s.id and stage = 'return') = 2 then
    update swaps set status = 'completed', completed_at = now() where id = s.id;
  end if;
  return out_flags;
end $$;

create function public.set_car_listed(p_car uuid, p_listed boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  update cars set status = case when p_listed then 'active' else 'paused' end
  where id = p_car and owner_id = auth.uid() and status in ('active','paused');
  if not found then raise exception 'Only an approved car can be paused or relisted.'; end if;
end $$;

-- ---------------------------------------------------------------------------
-- Team functions
-- ---------------------------------------------------------------------------

create function public.require_team() returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_team() then raise exception 'Only the Swapa team can do this.'; end if;
end $$;

create function public.team_set_permit(p_user uuid, p_checked boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform require_team();
  update profiles set permit_checked = p_checked where id = p_user;
end $$;

create function public.team_set_membership(p_user uuid, p_status text, p_until date default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform require_team();
  update profiles set membership_status = p_status,
         membership_until = case when p_status = 'active' then coalesce(p_until, current_date + 365) else membership_until end
  where id = p_user;
end $$;

create function public.team_set_car(p_car uuid, p_status text default null, p_premium boolean default null,
                                    p_insured boolean default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform require_team();
  update cars set status  = coalesce(p_status, status),
                  premium = coalesce(p_premium, premium),
                  insured = coalesce(p_insured, insured)
  where id = p_car;
end $$;

-- Passes only when every item is ticked.
create function public.team_record_service(p_car uuid, p_km int, p_items jsonb, p_notes text default null)
returns boolean
language plpgsql security definer set search_path = public as $$
declare ok boolean;
begin
  perform require_team();
  select coalesce(bool_and(value::boolean), false) into ok from jsonb_each_text(p_items);
  insert into service_checks (car_id, checked_by, km, items, passed, notes)
  values (p_car, auth.uid(), p_km, p_items, ok, nullif(trim(p_notes), ''));
  update cars set km = greatest(km, p_km),
                  last_service_at = case when ok then current_date else last_service_at end,
                  last_service_km = case when ok then p_km else last_service_km end
  where id = p_car;
  return ok;
end $$;

create function public.admin_members()
returns table (id uuid, full_name text, email text, phone text, town text, cars int,
               permit_checked boolean, membership_status text, membership_until date,
               rules_accepted boolean, is_team boolean, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  perform require_team();
  return query
    select p.id, p.full_name, u.email::text, p.phone, p.town,
           (select count(*)::int from cars c where c.owner_id = p.id),
           p.permit_checked, p.membership_status, p.membership_until,
           p.rules_accepted_at is not null, p.is_team, p.created_at
    from profiles p join auth.users u on u.id = p.id
    order by p.created_at desc;
end $$;

create function public.admin_swaps() returns setof jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform require_team();
  return query select swap_json(s, auth.uid()) from swaps s order by s.created_at desc limit 200;
end $$;

create function public.admin_stats() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform require_team();
  return jsonb_build_object(
    'members',        (select count(*) from profiles),
    'to_activate',    (select count(*) from profiles where not member_can_swap(id) and full_name <> ''),
    'cars_ready',     (select count(*) from cars c where car_ready(c)),
    'to_inspect',     (select count(*) from cars where status = 'pending'),
    'on_the_road',    (select count(*) from swaps where status = 'in_progress'),
    'flagged_checks', (select count(*) from handover_checks where cardinality(flags) > 0
                         and created_at > now() - interval '30 days'),
    'signups',        (select count(*) from swapa_signups));
end $$;

-- ---------------------------------------------------------------------------
-- Function permissions
-- ---------------------------------------------------------------------------

revoke execute on all functions in schema public from public, anon;
grant execute on function public.market(date, date) to anon, authenticated;
grant execute on function
  public.is_team(), public.member_can_swap(uuid), public.car_ready(public.cars), public.car_rate(public.cars),
  public.has_contact_details(text), public.first_name(uuid), public.is_swap_participant(uuid),
  public.is_swap_participant_path(text), public.car_busy(uuid, date, date, uuid), public.completed_swaps(uuid),
  public.my_swaps(), public.request_swap(uuid, uuid, date, date, text), public.respond_swap(uuid, boolean),
  public.cancel_swap(uuid), public.record_check(uuid, uuid, text, int, int, jsonb, text, text[]),
  public.set_car_listed(uuid, boolean),
  public.team_set_permit(uuid, boolean), public.team_set_membership(uuid, text, date),
  public.team_set_car(uuid, text, boolean, boolean), public.team_record_service(uuid, int, jsonb, text),
  public.admin_members(), public.admin_swaps(), public.admin_stats()
  to authenticated;
-- swap_json takes any viewer id, so only the functions above may call it
revoke execute on function public.swap_json(public.swaps, uuid) from authenticated;
-- row-level security policies call these as the signed-in member
grant execute on function public.has_contact_details(text) to anon;

-- ---------------------------------------------------------------------------
-- Storage: car photos (public) and handover photos (participants and team)
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public) values
  ('car-photos', 'car-photos', true),
  ('handover-photos', 'handover-photos', false)
on conflict (id) do nothing;

create policy "car photos: owner uploads to own folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'car-photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "car photos: owner replaces own" on storage.objects for update to authenticated
  using (bucket_id = 'car-photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "car photos: owner deletes own" on storage.objects for delete to authenticated
  using (bucket_id = 'car-photos' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "handover photos: participants upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'handover-photos' and public.is_swap_participant_path((storage.foldername(name))[1]));
create policy "handover photos: participants and team read" on storage.objects for select to authenticated
  using (bucket_id = 'handover-photos'
         and (public.is_swap_participant_path((storage.foldername(name))[1]) or public.is_team()));

-- ---------------------------------------------------------------------------
-- Live chat
-- ---------------------------------------------------------------------------

do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.messages;
  end if;
end $$;
