-- Only the member who asks for a swap pays.
--
-- The requester pays the Swapa team the daily rate of the car they receive, for
-- each day. The owner whose car was asked for pays nothing for that swap. So an
-- owner can approve once they have picked the request and the requester's fee
-- is in. (swaps.owner_rate and owner_paid_at are no longer used.)

create or replace function public.respond_swap(p_swap uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = public as $$
declare s swaps;
begin
  select * into s from swaps where id = p_swap for update;
  if s.id is null or s.owner_id <> auth.uid() then raise exception 'Only the car''s owner can answer this request.'; end if;
  if s.status not in ('requested','selected') then raise exception 'This request has already been answered.'; end if;

  if p_accept then
    if s.status <> 'selected' then raise exception 'Pick this car first, then approve once its fee is paid.'; end if;
    if s.requester_paid_at is null then
      raise exception 'The member asking for this swap must pay their fee to the Swapa team before you can approve.';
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

create or replace function public.unselect_swap(p_swap uuid) returns void
language plpgsql security definer set search_path = public as $$
declare s swaps;
begin
  select * into s from swaps where id = p_swap for update;
  if s.id is null or s.owner_id <> auth.uid() then raise exception 'Only the car''s owner can change the pick.'; end if;
  if s.status <> 'selected' then raise exception 'This car isn''t picked.'; end if;
  if s.requester_paid_at is not null then
    raise exception 'The fee has already been paid for this pick. Ask the Swapa team to change it.';
  end if;
  update swaps set status = 'requested', selected_at = null where id = s.id;
end $$;

create or replace function public.team_set_swap_paid(p_swap uuid, p_side text, p_paid boolean) returns void
language plpgsql security definer set search_path = public as $$
declare s swaps;
begin
  perform require_team();
  -- Only the member who asks for the swap pays.
  if p_side <> 'requester' then raise exception 'Only the member asking for the swap pays a fee.'; end if;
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
                         and requester_paid_at is null),
    'flagged_checks', (select count(*) from handover_checks where cardinality(flags) > 0
                         and created_at > now() - interval '30 days'),
    'signups',        (select count(*) from swapa_signups));
end $$;

update public.swaps set owner_paid_at = null where owner_paid_at is not null;
