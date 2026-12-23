-- Chat while a car is picked, faster row-level security, and indexes.
--
-- * Members could not send chat messages once the owner had picked their car
--   ('selected'), because the send rule predates that step. Now they can.
-- * Policies call auth.uid() and is_team() once per query, not once per row
--   (Supabase advisor: auth_rls_initplan).
-- * Indexes for the foreign keys the app joins and filters on
--   (Supabase advisor: unindexed_foreign_keys).

drop policy "own profile or team" on public.profiles;
create policy "own profile or team" on public.profiles for select
  using (id = (select auth.uid()) or (select public.is_team()));
drop policy "update own profile" on public.profiles;
create policy "update own profile" on public.profiles for update
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

drop policy "own cars or team" on public.cars;
create policy "own cars or team" on public.cars for select
  using (owner_id = (select auth.uid()) or (select public.is_team()));
drop policy "add own cars" on public.cars;
create policy "add own cars" on public.cars for insert
  with check (owner_id = (select auth.uid()));
drop policy "edit own cars" on public.cars;
create policy "edit own cars" on public.cars for update
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

drop policy "car owner or team" on public.service_checks;
create policy "car owner or team" on public.service_checks for select
  using ((select public.is_team())
         or exists (select 1 from public.cars c where c.id = service_checks.car_id and c.owner_id = (select auth.uid())));

drop policy "participants or team" on public.swaps;
create policy "participants or team" on public.swaps for select
  using ((select auth.uid()) in (requester_id, owner_id) or (select public.is_team()));

drop policy "participants send" on public.messages;
create policy "participants send" on public.messages for insert
  with check (
    sender_id = (select auth.uid())
    and exists (select 1 from public.swaps s
                where s.id = messages.swap_id
                  and (select auth.uid()) in (s.requester_id, s.owner_id)
                  and s.status in ('requested','selected','accepted','in_progress')));

create index if not exists swaps_owner_car_idx on public.swaps (owner_car_id);
create index if not exists swaps_requester_car_idx on public.swaps (requester_car_id);
create index if not exists handover_checks_car_idx on public.handover_checks (car_id);
create index if not exists handover_checks_recorded_by_idx on public.handover_checks (recorded_by);
create index if not exists messages_sender_idx on public.messages (sender_id);
create index if not exists service_checks_checked_by_idx on public.service_checks (checked_by);
