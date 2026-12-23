-- Checks the migration's rules on plain Postgres. Run with: npm run test:db
\set ON_ERROR_STOP on
\set QUIET on
set client_min_messages = warning;

create schema tests;
grant usage on schema tests to anon, authenticated;

-- Fails unless running `q` raises an error whose message matches `pattern`.
create function tests.throws(q text, pattern text) returns void language plpgsql as $$
begin
  execute q;
  raise exception 'expected an error matching "%" from: %', pattern, q;
exception when others then
  if sqlerrm like 'expected an error%' then raise; end if;
  if sqlerrm !~* pattern then
    raise exception 'wrong error for: %  got: %  wanted: %', q, sqlerrm, pattern;
  end if;
end $$;

create function tests.eq(got anyelement, want anyelement, label text) returns void language plpgsql as $$
begin
  if got is distinct from want then raise exception '% : got %, wanted %', label, got, want; end if;
end $$;
grant execute on all functions in schema tests to anon, authenticated;

-- People
\set T '00000000-0000-0000-0000-00000000000a'
\set A '00000000-0000-0000-0000-00000000000b'
\set B '00000000-0000-0000-0000-00000000000c'
\set C '00000000-0000-0000-0000-00000000000d'
insert into auth.users (id, email, raw_user_meta_data) values
  (:'T', 'team@example.com', '{"full_name":"Tess Team"}'),
  (:'A', 'alice@example.com', '{"full_name":"Alice Akello"}'),
  (:'B', 'bob@example.com', '{"name":"Bob Okello"}'),
  (:'C', 'carol@example.com', '{}');
update profiles set is_team = true where id = :'T';
select tests.eq((select count(*) from profiles), 4::bigint, 'a profile for every sign-in');

-- ---- Members fill in their profile and add cars
select set_config('request.jwt.claim.sub', :'A', false); set role authenticated;
update profiles set phone = '0772123456', town = 'Kampala', rules_accepted_at = now() where id = :'A';
select tests.throws($$update profiles set permit_checked = true where id = auth.uid()$$, 'permission denied');
select tests.throws($$update profiles set phone = '12345' where id = auth.uid()$$, 'check constraint');
select tests.eq((select count(*) from profiles), 1::bigint, 'members see only their own profile');
insert into cars (make, model, year, plate, body, gear, fuel, seats, km, town)
  values ('Toyota', 'Harrier', 2016, 'UBK 482T', 'SUV', 'Automatic', 'Petrol', 5, 84500, 'Kampala');
select tests.throws($$insert into cars (make, model, year, plate, body, gear, fuel, seats, km, town, premium)
  values ('X','Y',2016,'UAA 111A','SUV','Automatic','Petrol',5,1,'K', true)$$, 'permission denied');
select tests.throws($$insert into cars (make, model, year, plate, body, gear, fuel, seats, km, town)
  values ('X','Y',2016,'ubk482t','SUV','Automatic','Petrol',5,1,'K')$$, 'duplicate key');
select tests.eq((select status from cars where plate = 'UBK 482T'), 'pending', 'new cars wait for inspection');
select tests.throws($$select team_set_permit(auth.uid(), true)$$, 'Only the Swapa team');
select tests.throws($$select first_name(auth.uid())$$, 'permission denied');
select tests.throws($$select member_can_swap(auth.uid())$$, 'permission denied');
select tests.throws($$select * from swap_json(null::swaps, auth.uid())$$, 'permission denied');
select tests.throws($$select * from admin_members()$$, 'Only the Swapa team');
reset role;

select set_config('request.jwt.claim.sub', :'B', false); set role authenticated;
update profiles set rules_accepted_at = now(), town = 'Entebbe' where id = :'B';
insert into cars (make, model, year, plate, body, gear, fuel, seats, km, town)
  values ('Toyota', 'Hilux', 2018, 'UAZ 905Q', 'Pickup', 'Manual', 'Diesel', 5, 96200, 'Entebbe');
select tests.eq((select count(*) from cars), 1::bigint, 'members see only their own cars');
reset role;

select set_config('request.jwt.claim.sub', :'C', false); set role authenticated;
insert into cars (make, model, year, plate, body, gear, fuel, seats, km, town)
  values ('Toyota', 'Vitz', 2016, 'UBF 077C', 'Hatchback', 'Automatic', 'Petrol', 5, 61800, 'Kampala');
reset role;

select set_config('request.jwt.claim.sub', :'A', false); set role authenticated;
select tests.eq((select count(*) from market()), 0::bigint, 'unapproved cars stay off the market');
reset role;

-- ---- The team checks members and cars
select set_config('request.jwt.claim.sub', :'T', false); set role authenticated;
select tests.eq((select count(*) from admin_members()), 4::bigint, 'team sees every member');
select team_set_permit(:'A', true), team_set_permit(:'B', true);
select team_set_membership(:'A', 'active'), team_set_membership(:'B', 'active');
select team_set_car(id, 'active', null, true) from cars;
select tests.eq(team_record_service(id, km, '{"oil":true,"tyres":true}'), true, 'all ticked passes')
  from cars where plate in ('UBK 482T', 'UAZ 905Q');
select tests.eq(team_record_service(id, km, '{"oil":true,"tyres":false}'), false, 'one unticked fails')
  from cars where plate = 'UBF 077C';
select tests.eq((admin_stats()->>'cars_ready')::int, 2, 'two cars ready');
reset role;

-- ---- Browsing
select set_config('request.jwt.claim.sub', '', false); set role anon;
select tests.eq((select count(*) from market()), 2::bigint, 'visitors see ready cars');
select tests.eq((select count(*) from market() where owner_first is not null), 0::bigint, 'visitors see no owner names');
select tests.throws($$select * from cars$$, 'permission denied');
reset role;

select set_config('request.jwt.claim.sub', :'A', false); set role authenticated;
select tests.eq((select owner_first from market() where model = 'Hilux'), 'Bob', 'members see first names only');
select tests.eq((select mine from market() where model = 'Harrier'), true, 'own car marked');
select tests.eq((select rate from market() where model = 'Hilux'), 150000, 'pickup is Family & 4x4');
reset role;

-- ---- Requesting and answering
select set_config('request.jwt.claim.sub', :'C', false); set role authenticated;
select tests.throws(format($$select request_swap(%L, %L, current_date, current_date + 1)$$,
  (select id from public.cars where plate = 'UAZ 905Q'), (select id from public.cars where plate = 'UBF 077C')),
  'membership must be active');
reset role;

select (select id from cars where plate = 'UBK 482T') as harrier, (select id from cars where plate = 'UAZ 905Q') as hilux \gset

select set_config('request.jwt.claim.sub', :'A', false); set role authenticated;
select tests.throws(format($$select request_swap(%L, %L, current_date, current_date + 1, 'call me on 0772 123 456')$$,
  :'hilux', :'harrier'), 'phone numbers');
select tests.throws(format($$select request_swap(%L, %L, current_date - 1, current_date)$$, :'hilux', :'harrier'), 'past');
select tests.throws(format($$select request_swap(%L, %L, current_date, current_date)$$, :'harrier', :'hilux'), 'own cars');
select request_swap(:'hilux', :'harrier', current_date, current_date + 1, 'Moving furniture to Wakiso.') as swap1 \gset
select tests.eq((select requester_rate from swaps), 150000, 'rate fixed at request');
select tests.eq((select s->'cars'->'owner'->>'plate' from my_swaps() s), null, 'plate hidden until confirmed');
select tests.throws(format($$select respond_swap(%L, true)$$, :'swap1'), 'Only the car''s owner');
select tests.throws($$update swaps set status = 'accepted'$$, 'permission denied');
reset role;

select set_config('request.jwt.claim.sub', :'B', false); set role authenticated;
select tests.throws(format($$select respond_swap(%L, true)$$, :'swap1'), 'Pick this car first');
select tests.throws(format($$select team_set_swap_paid(%L, 'owner', true)$$, :'swap1'), 'Only the Swapa team');
select select_swap(:'swap1');
select tests.eq((select s->>'status' from my_swaps() s), 'selected', 'owner picks the offered car');
select tests.throws(format($$select select_swap(%L)$$, :'swap1'), 'already been answered');
select tests.throws(format($$select respond_swap(%L, true)$$, :'swap1'), 'must pay their fee');
select unselect_swap(:'swap1');
select tests.eq((select s->>'status' from my_swaps() s), 'requested', 'owner can change the pick before anyone pays');
select select_swap(:'swap1');
select tests.throws($$update swaps set owner_paid_at = now()$$, 'permission denied');
reset role;

select set_config('request.jwt.claim.sub', :'A', false); set role authenticated;
select tests.throws(format($$select select_swap(%L)$$, :'swap1'), 'Only the car''s owner');
select tests.throws(format($$select team_set_swap_paid(%L, 'requester', true)$$, :'swap1'), 'Only the Swapa team');
reset role;

select set_config('request.jwt.claim.sub', :'T', false); set role authenticated;
select tests.eq((admin_stats()->>'fees_due')::int, 1, 'fee due from the requester');
select tests.throws(format($$select team_set_swap_paid(%L, 'owner', true)$$, :'swap1'), 'Only the member asking');
select team_set_swap_paid(:'swap1', 'requester', true);
select tests.eq((admin_stats()->>'fees_due')::int, 0, 'requester''s fee paid');
reset role;

select set_config('request.jwt.claim.sub', :'B', false); set role authenticated;
select tests.eq((select (s->>'requester_paid')::boolean from my_swaps() s), true, 'owner sees the requester has paid');
select tests.eq((select (s->>'owner_paid')::boolean from my_swaps() s), false, 'the owner pays nothing');
select tests.throws(format($$select unselect_swap(%L)$$, :'swap1'), 'already been paid');
reset role;

select set_config('request.jwt.claim.sub', :'B', false); set role authenticated;
select respond_swap(:'swap1', true);
select tests.eq((select s->'cars'->'requester'->>'plate' from my_swaps() s), 'UBK 482T', 'plate shown once confirmed');
select tests.throws(format($$select respond_swap(%L, false)$$, :'swap1'), 'already been answered');
reset role;

select set_config('request.jwt.claim.sub', :'A', false); set role authenticated;
select tests.throws(format($$select request_swap(%L, %L, current_date + 1, current_date + 3)$$, :'hilux', :'harrier'),
  'already booked');
select tests.eq((select busy from market(current_date, current_date) where model = 'Hilux'), true, 'booked car shows busy');
reset role;

-- ---- Chat
select set_config('request.jwt.claim.sub', :'A', false); set role authenticated;
insert into messages (swap_id, body) values (:'swap1', 'Lugogo petrol station at 9?');
select tests.throws(format($$insert into messages (swap_id, body) values (%L, 'mail me at a@b.com')$$, :'swap1'),
  'check constraint');
select tests.throws(format($$insert into messages (swap_id, body) values (%L, 'ring 0701234567')$$, :'swap1'),
  'check constraint');
reset role;

select set_config('request.jwt.claim.sub', :'C', false); set role authenticated;
select tests.eq((select count(*) from messages), 0::bigint, 'outsiders can''t read the chat');
select tests.eq((select count(*) from my_swaps()), 0::bigint, 'outsiders can''t see the swap');
select tests.throws(format($$insert into messages (swap_id, body) values (%L, 'hello')$$, :'swap1'), 'row-level security');
select tests.throws(format($$select record_check(%L, %L, 'pickup', 90, 1)$$, :'swap1', :'hilux'), 'Swap not found');
reset role;

-- ---- Handover checks
select set_config('request.jwt.claim.sub', :'B', false); set role authenticated;
select tests.throws(format($$select record_check(%L, %L, 'pickup', 90, 96200)$$, :'swap1', :'hilux'),
  'receiving the car');
reset role;

select set_config('request.jwt.claim.sub', :'A', false); set role authenticated;
select tests.eq(cardinality(record_check(:'swap1', :'hilux', 'pickup', 70, 96210)), 1, 'low fuel flagged');
select tests.eq((select status from swaps), 'in_progress', 'pick-up starts the swap');
select tests.throws(format($$select record_check(%L, %L, 'pickup', 90, 96210)$$, :'swap1', :'hilux'), 'already been recorded');
select tests.throws(format($$select record_check(%L, %L, 'return', 90, 96500)$$, :'swap1', :'hilux'), 'owner does its return');
select tests.throws(format($$select cancel_swap(%L)$$, :'swap1'), 'hasn''t started');
reset role;

select set_config('request.jwt.claim.sub', :'B', false); set role authenticated;
select tests.throws(format($$select record_check(%L, %L, 'return', 70, 96000)$$, :'swap1', :'hilux'), 'can''t be lower');
select tests.eq(cardinality(record_check(:'swap1', :'hilux', 'return', 60, 96600)), 1, 'returned with less fuel flagged');
select tests.eq(cardinality(record_check(:'swap1', :'harrier', 'pickup', 90, 84500)), 0, 'clean pick-up');
reset role;

select set_config('request.jwt.claim.sub', :'A', false); set role authenticated;
select tests.eq(cardinality(record_check(:'swap1', :'harrier', 'return', 90, 84900)), 0, 'clean return');
select tests.eq((select status from swaps), 'completed', 'both returns complete the swap');
select tests.eq((select km from cars where id = :'harrier'), 84900, 'odometer follows the checks');
select tests.eq((select owner_swaps from market() where model = 'Hilux'), 1, 'completed swaps counted');

-- ---- Several requests for one car: pick one, the requester pays, approve
select set_config('request.jwt.claim.sub', :'T', false); set role authenticated;
select team_set_permit(:'C', true), team_set_membership(:'C', 'active');
select team_record_service(id, km, '{"oil":true,"tyres":true}') from cars where plate = 'UBF 077C';
reset role;
select (select id from cars where plate = 'UBF 077C') as vitz \gset

select set_config('request.jwt.claim.sub', :'C', false); set role authenticated;
update profiles set full_name = 'Carol Nambi', phone = '0701234567', town = 'Kampala', rules_accepted_at = now() where id = :'C';
select request_swap(:'hilux', :'vitz', current_date + 10, current_date + 12) as swap_c \gset
reset role;
select set_config('request.jwt.claim.sub', :'A', false); set role authenticated;
select request_swap(:'hilux', :'harrier', current_date + 11, current_date + 13) as swap_a \gset
reset role;

select set_config('request.jwt.claim.sub', :'B', false); set role authenticated;
select tests.eq((select count(*) from my_swaps() s where s->>'status' = 'requested'), 2::bigint, 'owner sees both requests');
select select_swap(:'swap_c');
insert into messages (swap_id, body) values (:'swap_c', 'Picked your Vitz. Pay the fee and I''ll approve.');
select tests.eq((select count(*) from messages where swap_id = :'swap_c'), 1::bigint, 'chat works once a car is picked');
select tests.throws(format($$select select_swap(%L)$$, :'swap_a'), 'already picked a car for those dates');
reset role;
select set_config('request.jwt.claim.sub', :'T', false); set role authenticated;
select team_set_swap_paid(:'swap_c', 'requester', true);
reset role;
select set_config('request.jwt.claim.sub', :'B', false); set role authenticated;
select respond_swap(:'swap_c', true);
reset role;
select tests.eq((select status from swaps where id = :'swap_c'), 'accepted', 'picked and paid request approved');
select tests.eq((select status from swaps where id = :'swap_a'), 'declined', 'other requests for those dates declined');
select set_config('request.jwt.claim.sub', :'T', false); set role authenticated;
select tests.throws(format($$select team_set_swap_paid(%L, 'requester', false)$$, :'swap_c'), 'before approval');
reset role;

-- ---- Owners editing cars
select set_config('request.jwt.claim.sub', :'A', false); set role authenticated;
select tests.throws($$update cars set km = 100 where plate = 'UBK 482T'$$, 'can''t go down');
update cars set description = 'Clean and quiet.' where plate = 'UBK 482T';
select tests.eq((select status from cars where plate = 'UBK 482T'), 'active', 'small edits keep the listing');
select set_car_listed(:'harrier', false);
select tests.eq((select status from cars where plate = 'UBK 482T'), 'paused', 'owner can pause');
update cars set plate = 'UBK 999T' where plate = 'UBK 482T';
select tests.eq((select status from cars where id = :'harrier'), 'pending', 'changing the plate needs a new inspection');
select tests.throws(format($$select set_car_listed(%L, true)$$, :'harrier'), 'Only an approved car');
update cars set insurance_until = current_date + 200 where id = :'harrier';
reset role;
select tests.eq((select insured from cars where id = :'harrier'), false, 'new insurance details need a new check');

-- ---- Sign-up list
select set_config('request.jwt.claim.sub', '', false); set role anon;
insert into swapa_signups (kind, name, phone, town, consent) values ('member', 'Grace', '0772000000', 'Mukono', true);
select tests.throws($$insert into swapa_signups (kind, name, phone, town, consent) values ('member', 'X', '1', 'Y', false)$$,
  'row-level security');
select tests.throws($$select * from swapa_signups$$, 'permission denied');
reset role;
select set_config('request.jwt.claim.sub', :'A', false); set role authenticated;
select tests.eq((select count(*) from swapa_signups), 0::bigint, 'members can''t read sign-ups');
reset role;
select set_config('request.jwt.claim.sub', :'T', false); set role authenticated;
select tests.eq((select count(*) from swapa_signups), 1::bigint, 'team reads sign-ups');
select tests.eq((select count(*) from admin_swaps()), 3::bigint, 'team sees all swaps');
reset role;

-- ---- Storage
select set_config('request.jwt.claim.sub', :'A', false); set role authenticated;
insert into storage.objects (bucket_id, name) values ('car-photos', :'A' || '/harrier.jpg');
select tests.throws(format($$insert into storage.objects (bucket_id, name) values ('car-photos', '%s/x.jpg')$$, :'B'),
  'row-level security');
insert into storage.objects (bucket_id, name) values ('handover-photos', :'swap1' || '/pickup-1.jpg');
select tests.throws($$insert into storage.objects (bucket_id, name) values ('handover-photos', 'not-a-uuid/x.jpg')$$,
  'row-level security');
reset role;
select set_config('request.jwt.claim.sub', :'C', false); set role authenticated;
select tests.throws(format($$insert into storage.objects (bucket_id, name) values ('handover-photos', '%s/x.jpg')$$, :'swap1'),
  'row-level security');
select tests.eq((select count(*) from storage.objects where bucket_id = 'handover-photos'), 0::bigint,
  'outsiders can''t see handover photos');
reset role;

