-- Portable: psql < supabase/tests/security.sql on a disposable migrated Supabase database.
-- The entire test rolls back. npm run test:db runs it with actual RLS in PGlite PostgreSQL.
begin;
create function pg_temp.assert_ok(ok boolean, check_name text) returns text language plpgsql as $$
begin if ok is distinct from true then raise exception 'FAILED: %',check_name; end if; return check_name; end; $$;
create function pg_temp.assert_rejected(statement text, check_name text) returns text language plpgsql as $$
declare rejected boolean:=false;
begin begin execute statement; exception when others then rejected:=true; end;
 if not rejected then raise exception 'FAILED (allowed): %',check_name; end if; return check_name; end; $$;
create function pg_temp.payload() returns jsonb language sql as $$ select '{"version":1,"title":"Classes","semester":"Fall 2026","startDate":"2026-09-01","endDate":"2026-12-20","timezone":"America/Chicago","courses":[{"code":"CSCI 2021","title":"Machine Architecture","section":"001","meetings":[{"type":"Lecture","weekdays":[1,3,5],"startTime":"09:00","endTime":"10:15","startDate":"2026-09-01","endDate":"2026-12-20","exceptions":[]}]}]}'::jsonb; $$;
insert into auth.users(id,raw_user_meta_data) values
('10000000-0000-0000-0000-000000000001','{"full_name":"Alex"}'),
('20000000-0000-0000-0000-000000000002','{"full_name":"Nick"}'),
('30000000-0000-0000-0000-000000000003','{"full_name":"Will"}');
select pg_temp.assert_ok((select count(*)=3 from public.profiles),'auth trigger creates profiles') as check_name;
set local role authenticated;
select set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000002',true);
select public.import_schedule(pg_temp.payload());
select pg_temp.assert_rejected($x$select public.import_schedule(pg_temp.payload()-'version',true)$x$,'imports require an explicit supported version') as check_name;
select pg_temp.assert_ok((select count(*)=1 from public.schedules),'owner sees own schedule') as check_name;
select pg_temp.assert_rejected('select public.import_schedule(pg_temp.payload())','replacement requires explicit confirmation') as check_name;
select pg_temp.assert_rejected('select public.import_schedule(pg_temp.payload(),null)','null is not replacement confirmation') as check_name;
select public.import_schedule(pg_temp.payload(),true);
select public.import_schedule(pg_temp.payload(),true);
select pg_temp.assert_ok((select count(*)=1 from public.schedules) and (select count(*)=1 from public.courses) and (select count(*)=1 from public.meetings),'repeated replacement is idempotent') as check_name;
select pg_temp.assert_rejected($x$select public.import_schedule(jsonb_set(pg_temp.payload(),'{courses,0,meetings,0,endTime}','"08:00"'),true)$x$,'invalid import rolls back') as check_name;
select pg_temp.assert_ok((select count(*)=1 from public.courses),'failed replacement preserves previous courses') as check_name;
select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000001',true);
select pg_temp.assert_ok((select count(*)=0 from public.schedules) and (select count(*)=0 from public.courses) and (select count(*)=0 from public.meetings),'A cannot read B private schedule or children') as check_name;
select pg_temp.assert_rejected($x$insert into public.friendships(user_low,user_high) values('10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000002')$x$,'cannot forge friendship') as check_name;
select pg_temp.assert_rejected($x$select public.send_friend_request('10000000-0000-0000-0000-000000000001')$x$,'cannot request self') as check_name;
select public.send_friend_request('20000000-0000-0000-0000-000000000002');
select set_config('test.request_id',(select id::text from public.friend_requests limit 1),true);
select pg_temp.assert_rejected($x$select public.send_friend_request('20000000-0000-0000-0000-000000000002')$x$,'duplicate requests rejected') as check_name;
select pg_temp.assert_rejected($x$select public.respond_friend_request((select id from public.friend_requests limit 1),true)$x$,'sender cannot accept as recipient') as check_name;
select pg_temp.assert_rejected($x$insert into public.friend_requests(sender_id,recipient_id) values('20000000-0000-0000-0000-000000000002','30000000-0000-0000-0000-000000000003')$x$,'cannot forge sender') as check_name;
select set_config('request.jwt.claim.sub','30000000-0000-0000-0000-000000000003',true);
select pg_temp.assert_ok((select count(*)=0 from public.friend_requests),'unrelated user cannot read requests') as check_name;
select pg_temp.assert_rejected($x$select public.respond_friend_request(current_setting('test.request_id')::uuid,true)$x$,'unrelated user cannot accept a known request ID') as check_name;
select set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000002',true);
select public.respond_friend_request((select id from public.friend_requests limit 1),true);
select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000001',true);
select pg_temp.assert_ok((select count(*)=1 from public.friendships) and (select count(*)=0 from public.schedules),'accepted friendship does not override private visibility') as check_name;
select set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000002',true);
update public.schedules set visibility='friends';
select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000001',true);
select pg_temp.assert_ok((select count(*)=1 from public.schedules) and (select count(*)=1 from public.courses) and (select count(*)=1 from public.meetings),'shared schedule and children visible to accepted friend') as check_name;
select pg_temp.assert_rejected($x$update public.courses set title='Forged'$x$,'cannot modify friend courses') as check_name;
with modified as (update public.schedules set title='Forged' returning id) select pg_temp.assert_ok((select count(*)=0 from modified),'cannot modify friend schedule') as check_name;
delete from public.friendships;
select pg_temp.assert_ok((select count(*)=0 from public.schedules) and (select count(*)=0 from public.meetings),'removing friendship revokes access') as check_name;
select public.send_friend_request('20000000-0000-0000-0000-000000000002');
delete from public.friend_requests;
select pg_temp.assert_ok((select count(*)=0 from public.friend_requests),'sender can cancel request') as check_name;
select public.send_friend_request('20000000-0000-0000-0000-000000000002');
select set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000002',true);
select public.respond_friend_request((select id from public.friend_requests limit 1),false);
select pg_temp.assert_ok((select count(*)=0 from public.friendships) and (select count(*)=0 from public.friend_requests),'declining does not create friendship') as check_name;
-- Basic profile discovery intentionally exposes only selected identity fields.
select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000001',true);
select pg_temp.assert_ok((select count(*)=1 from public.search_profiles('g_200')),'discoverable usernames can be found') as check_name;
select pg_temp.assert_ok((select count(*)=1 from public.profiles),'unrelated profiles cannot be directly enumerated') as check_name;
select set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000002',true);
update public.profiles set discoverable=false;
select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000001',true);
select pg_temp.assert_ok((select count(*)=0 from public.search_profiles('g_200')),'profile discovery opt-out is respected') as check_name;
select public.import_schedule(pg_temp.payload() || '{"ownerId":"20000000-0000-0000-0000-000000000002"}'::jsonb);
select pg_temp.assert_ok((select bool_and(owner_id='10000000-0000-0000-0000-000000000001'::uuid) from public.schedules),'import derives owner exclusively from authentication') as check_name;
delete from public.schedules;
set local role anon;
select set_config('request.jwt.claim.sub','',true);
select pg_temp.assert_rejected('select * from public.schedules','anonymous schedule reads denied') as check_name;
select pg_temp.assert_rejected('select public.import_schedule(pg_temp.payload())','anonymous import denied') as check_name;
select pg_temp.assert_rejected('select * from public.profiles','anonymous profile enumeration denied') as check_name;
rollback;
