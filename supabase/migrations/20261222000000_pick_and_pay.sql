-- Picking a car and paying before a swap is approved.
--
-- An owner can get several requests for the same car, each offering a different
-- car in return. The owner first picks one of the offered cars ('selected'). Then
-- both members pay the Swapa team their fee: the daily rate of the car they
-- receive, for each day. The team records each payment. Only when both fees are
-- in can the owner approve the swap ('accepted').
--
--   requested -> selected -> accepted -> in_progress -> completed
--        \           \           \
--         declined / cancelled at any point before the swap starts

alter table public.swaps drop constraint swaps_status_check;
alter table public.swaps add constraint swaps_status_check
  check (status in ('requested','selected','accepted','in_progress','completed','declined','cancelled'));
alter table public.swaps
  add column selected_at        timestamptz,
  add column requester_paid_at  timestamptz,
  add column owner_paid_at      timestamptz;

-- At most one picked request per car for overlapping dates.
create function public.car_picked(p_car uuid, p_from date, p_to date, p_ignore uuid default null) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from swaps
    where p_car in (requester_car_id, owner_car_id)
      and status = 'selected'
      and id is distinct from p_ignore
      and start_date <= p_to and end_date >= p_from)
$$;

-- One swap as the viewer sees it, now with the pick and both payments.
create or replace function public.swap_json(s public.swaps, p_viewer uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', s.id, 'status', s.status, 'start', s.start_date, 'end', s.end_date,
    'message', s.message, 'created_at', s.created_at,
    'i_am_owner', s.owner_id = p_viewer,
    'requester_id', s.requester_id, 'owner_id', s.owner_id,
    'requester_first', first_name(s.requester_id), 'owner_first', first_name(s.owner_id),
    'requester_swaps', completed_swaps(s.requester_id),
    'requester_rate', s.requester_rate, 'owner_rate', s.owner_rate,
    'selected_at', s.selected_at,
    'requester_paid', s.requester_paid_at is not null, 'owner_paid', s.owner_paid_at is not null,
    'cars', jsonb_build_object(
      'requester', (select jsonb_build_object('id', c.id, 'name', c.make || ' ' || c.model, 'body', c.body,
                     'paint', c.paint, 'photo_path', c.photo_path, 'year', c.year, 'make', c.make,
                     'model', c.model, 'seats', c.seats, 'gear', c.gear, 'fuel', c.fuel, 'km', c.km,
                     'town', c.town, 'premium', c.premium,
                     'plate', case when s.status in ('accepted','in_progress','completed') or is_team() then c.plate end)
                    from cars c where c.id = s.requester_car_id),
      'owner', (select jsonb_build_object('id', c.id, 'name', c.make || ' ' || c.model, 'body', c.body,
                     'paint', c.paint, 'photo_path', c.photo_path, 'year', c.year, 'make', c.make,
                     'model', c.model, 'seats', c.seats, 'gear', c.gear, 'fuel', c.fuel, 'km', c.km,
                     'town', c.town, 'premium', c.premium,
                     'plate', case when s.status in ('accepted','in_progress','completed') or is_team() then c.plate end)
                from cars c where c.id = s.owner_car_id)),
    'checks', coalesce((select jsonb_agg(jsonb_build_object('car_id', h.car_id, 'stage', h.stage, 'fuel', h.fuel,
                          'km', h.km, 'notes', h.notes, 'photos', h.photos, 'flags', h.flags,
                          'at', h.created_at) order by h.created_at)
                        from handover_checks h where h.swap_id = s.id), '[]'),
    'messages', (select count(*) from messages m where m.swap_id = s.id))
$$;

-- Step 1: the owner picks the car offered in one request.
create function public.select_swap(p_swap uuid) returns void
language plpgsql security definer set search_path = public as $$
declare s swaps;
begin
  select * into s from swaps where id = p_swap for update;
  if s.id is null or s.owner_id <> auth.uid() then raise exception 'Only the car''s owner can pick a request.'; end if;
  if s.status <> 'requested' then raise exception 'This request has already been answered.'; end if;

  perform 1 from cars where id in (s.requester_car_id, s.owner_car_id) order by id for update;
  if car_picked(s.owner_car_id, s.start_date, s.end_date, s.id) then
    raise exception 'You''ve already picked a car for those dates. Change that pick first.';
  end if;
  if car_picked(s.requester_car_id, s.start_date, s.end_date, s.id) then
    raise exception 'Another member has just picked that car for those dates. Choose another.';
  end if;
  if car_busy(s.owner_car_id, s.start_date, s.end_date, s.id)
     or car_busy(s.requester_car_id, s.start_date, s.end_date, s.id) then
    raise exception 'One of the cars has been booked for those dates since this request was sent.';
  end if;
  if not exists (select 1 from cars c where c.id = s.requester_car_id and car_ready(c))
     or not exists (select 1 from cars c where c.id = s.owner_car_id and car_ready(c))
     or not member_can_swap(s.requester_id) or not member_can_swap(s.owner_id) then
    raise exception 'One of the cars or members can''t swap right now. Ask the Swapa team.';
  end if;

  update swaps set status = 'selected', selected_at = now() where id = s.id;
end $$;

-- The owner changes their mind before anyone has paid.
create function public.unselect_swap(p_swap uuid) returns void
language plpgsql security definer set search_path = public as $$
declare s swaps;
begin
  select * into s from swaps where id = p_swap for update;
  if s.id is null or s.owner_id <> auth.uid() then raise exception 'Only the car''s owner can change the pick.'; end if;
  if s.status <> 'selected' then raise exception 'This car isn''t picked.'; end if;
  if s.requester_paid_at is not null or s.owner_paid_at is not null then
    raise exception 'A fee has already been paid for this pick. Ask the Swapa team to change it.';
  end if;
  update swaps set status = 'requested', selected_at = null where id = s.id;
end $$;

-- Step 3: approve once the car is picked and both fees are paid; or decline.
create or replace function public.respond_swap(p_swap uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = public as $$
declare s swaps;
begin
  select * into s from swaps where id = p_swap for update;
  if s.id is null or s.owner_id <> auth.uid() then raise exception 'Only the car''s owner can answer this request.'; end if;
  if s.status not in ('requested','selected') then raise exception 'This request has already been answered.'; end if;

  if p_accept then
    if s.status <> 'selected' then raise exception 'Pick this car first, then approve once both fees are paid.'; end if;
    if s.requester_paid_at is null or s.owner_paid_at is null then
      raise exception 'Both fees must be paid to the Swapa team before you can approve.';
    end if;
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
    update swaps set status = 'accepted', responded_at = now() where id = s.id;
    -- The other open requests for either car on those dates can no longer happen.
    update swaps set status = 'declined', responded_at = now()
    where id <> s.id and status = 'requested'
      and (requester_car_id in (s.requester_car_id, s.owner_car_id) or owner_car_id in (s.requester_car_id, s.owner_car_id))
      and start_date <= s.end_date and end_date >= s.start_date;
  else
    update swaps set status = 'declined', responded_at = now() where id = s.id;
  end if;
end $$;

create or replace function public.cancel_swap(p_swap uuid) returns void
language plpgsql security definer set search_path = public as $$
declare s swaps;
begin
  select * into s from swaps where id = p_swap for update;
  if s.id is null or auth.uid() not in (s.requester_id, s.owner_id) then raise exception 'Swap not found.'; end if;
  if s.status not in ('requested','selected','accepted') then
    raise exception 'Only a swap that hasn''t started can be cancelled.';
  end if;
  update swaps set status = 'cancelled' where id = s.id;
end $$;

-- Step 2: the Swapa team records each member's fee as it comes in.
create function public.team_set_swap_paid(p_swap uuid, p_side text, p_paid boolean) returns void
language plpgsql security definer set search_path = public as $$
declare s swaps;
begin
  perform require_team();
  if p_side not in ('requester','owner') then raise exception 'Unknown side.'; end if;
  select * into s from swaps where id = p_swap for update;
  if s.id is null then raise exception 'Swap not found.'; end if;
  if s.status <> 'selected' then raise exception 'Fees are recorded once the owner has picked the car, before approval.'; end if;
  if p_side = 'requester' then
    update swaps set requester_paid_at = case when p_paid then now() end where id = s.id;
  else
    update swaps set owner_paid_at = case when p_paid then now() end where id = s.id;
  end if;
end $$;

create or replace function public.admin_stats() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform require_team();
  return jsonb_build_object(
    'members',        (select count(*) from profiles),
    'to_activate',    (select count(*) from profiles where not member_can_swap(id) and full_name <> ''),
    'cars_ready',     (select count(*) from cars c where car_ready(c)),
    'to_inspect',     (select count(*) from cars where status = 'pending'),
    'on_the_road',    (select count(*) from swaps where status = 'in_progress'),
    'fees_due',       (select count(*) from swaps where status = 'selected'
                         and (requester_paid_at is null or owner_paid_at is null)),
    'flagged_checks', (select count(*) from handover_checks where cardinality(flags) > 0
                         and created_at > now() - interval '30 days'),
    'signups',        (select count(*) from swapa_signups));
end $$;

-- Permissions: new functions are callable by nobody until granted.
revoke execute on function public.car_picked(uuid, date, date, uuid), public.select_swap(uuid),
  public.unselect_swap(uuid), public.team_set_swap_paid(uuid, text, boolean)
  from public, anon, authenticated;
grant execute on function public.select_swap(uuid), public.unselect_swap(uuid),
  public.team_set_swap_paid(uuid, text, boolean)
  to authenticated;
