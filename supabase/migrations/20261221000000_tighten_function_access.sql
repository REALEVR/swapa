-- Supabase grants EXECUTE on new functions to `authenticated` directly, so the
-- first migration's `revoke ... from public, anon` left signed-in members able to
-- call internal helpers (for example first_name(any user id)). Members now get
-- only the functions the app calls and the ones row-level security needs.

revoke execute on all functions in schema public from public, anon, authenticated;

-- Anyone: the list of cars ready to swap.
grant execute on function public.market(date, date) to anon, authenticated;

-- Row-level security policies and check constraints run these as the member.
grant execute on function
  public.is_team(), public.is_swap_participant(uuid), public.is_swap_participant_path(text),
  public.has_contact_details(text)
  to authenticated;
grant execute on function public.has_contact_details(text) to anon;

-- What the app calls. Each one checks who is asking.
grant execute on function
  public.my_swaps(), public.request_swap(uuid, uuid, date, date, text), public.respond_swap(uuid, boolean),
  public.cancel_swap(uuid), public.record_check(uuid, uuid, text, int, int, jsonb, text, text[]),
  public.set_car_listed(uuid, boolean),
  public.team_set_permit(uuid, boolean), public.team_set_membership(uuid, text, date),
  public.team_set_car(uuid, text, boolean, boolean), public.team_record_service(uuid, int, jsonb, text),
  public.admin_members(), public.admin_swaps(), public.admin_stats()
  to authenticated;

-- These use nothing outside pg_catalog, so an empty search path is safe.
alter function public.car_ready(public.cars) set search_path = '';
alter function public.car_rate(public.cars) set search_path = '';
alter function public.has_contact_details(text) set search_path = '';
