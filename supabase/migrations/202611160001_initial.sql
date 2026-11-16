-- All application tables are RLS-protected. State transitions and atomic imports use narrowly scoped RPCs.
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (length(display_name) between 1 and 80),
  username text not null unique check (username ~ '^[a-z0-9_]{3,30}$'),
  avatar_url text check (length(avatar_url) <= 2048),
  discoverable boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.friend_requests (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.profiles(id) on delete cascade,
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  user_low uuid generated always as (least(sender_id, recipient_id)) stored,
  user_high uuid generated always as (greatest(sender_id, recipient_id)) stored,
  created_at timestamptz not null default now(),
  check (sender_id <> recipient_id), unique(user_low, user_high)
);
create index friend_requests_recipient on public.friend_requests(recipient_id);
create index friend_requests_sender on public.friend_requests(sender_id);
create table public.friendships (
  user_low uuid not null references public.profiles(id) on delete cascade,
  user_high uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(), primary key(user_low, user_high), check (user_low < user_high)
);
create index friendships_high on public.friendships(user_high);
create table public.schedules (
  id uuid primary key default gen_random_uuid(), owner_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (length(title) between 1 and 100), semester text not null check (length(semester) between 1 and 60),
  start_date date not null, end_date date not null, timezone text not null default 'America/Chicago',
  visibility text not null default 'private' check (visibility in ('private','friends')),
  imported_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique(owner_id, semester), check (end_date >= start_date and end_date - start_date <= 366)
);
create table public.courses (
  id uuid primary key default gen_random_uuid(), schedule_id uuid not null references public.schedules(id) on delete cascade,
  code text not null check (length(code) between 1 and 40), title text not null check (length(title) between 1 and 200),
  section text not null default '' check (length(section) <= 40), unique(schedule_id,code,title,section)
);
create index courses_schedule on public.courses(schedule_id);
create table public.meetings (
  id uuid primary key default gen_random_uuid(), course_id uuid not null references public.courses(id) on delete cascade,
  meeting_type text not null default 'Class' check (length(meeting_type) between 1 and 50),
  weekdays smallint[] not null check (cardinality(weekdays) between 1 and 7 and weekdays <@ array[0,1,2,3,4,5,6]::smallint[] and array_position(weekdays,null) is null),
  start_time time not null, end_time time not null, start_date date not null, end_date date not null,
  location text not null default '' check(length(location) <= 200), instructor text not null default '' check(length(instructor) <= 200),
  exceptions date[] not null default '{}' check(cardinality(exceptions) <= 366 and array_position(exceptions,null) is null),
  check(end_time > start_time), check(end_date >= start_date)
);
create index meetings_course on public.meetings(course_id);

create function public.touch_updated_at() returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at = now(); return new; end; $$;
create trigger profiles_updated before update on public.profiles for each row execute function public.touch_updated_at();
create trigger schedules_updated before update on public.schedules for each row execute function public.touch_updated_at();
create function public.create_profile() returns trigger language plpgsql security definer set search_path = '' as $$
begin
 insert into public.profiles(id,display_name,username,avatar_url) values (
   new.id, left(coalesce(nullif(trim(new.raw_user_meta_data->>'full_name'),''),'Gopher'),80),
   'g_' || replace(new.id::text,'-','')::varchar(28),
   case when new.raw_user_meta_data->>'avatar_url' ~ '^https://' then left(new.raw_user_meta_data->>'avatar_url',2048) else null end
 ); return new;
end; $$;
create trigger auth_user_profile after insert on auth.users for each row execute function public.create_profile();
-- Backfill when applying to a project that already has users.
insert into public.profiles(id,display_name,username)
 select id,'Gopher','g_' || replace(id::text,'-','')::varchar(28) from auth.users on conflict(id) do nothing;

alter table public.profiles enable row level security;
alter table public.friend_requests enable row level security;
alter table public.friendships enable row level security;
alter table public.schedules enable row level security;
alter table public.courses enable row level security;
alter table public.meetings enable row level security;

-- This helper bypasses only friendship RLS, preventing recursive policies. No caller-supplied actor.
create function public.are_friends(other_id uuid) returns boolean language sql stable security definer set search_path = '' as $$
 select exists(select 1 from public.friendships where user_low=least(auth.uid(),other_id) and user_high=greatest(auth.uid(),other_id));
$$;
create policy profiles_read on public.profiles for select to authenticated using (
 id=(select auth.uid()) or public.are_friends(id) or exists(select 1 from public.friend_requests r where (r.sender_id=(select auth.uid()) and r.recipient_id=id) or (r.recipient_id=(select auth.uid()) and r.sender_id=id))
);
create policy profiles_update on public.profiles for update to authenticated using(id=(select auth.uid())) with check(id=(select auth.uid()));
create policy requests_read on public.friend_requests for select to authenticated using((select auth.uid()) in (sender_id,recipient_id));
create policy requests_delete on public.friend_requests for delete to authenticated using((select auth.uid()) in (sender_id,recipient_id));
create policy friendships_read on public.friendships for select to authenticated using((select auth.uid()) in (user_low,user_high));
create policy friendships_delete on public.friendships for delete to authenticated using((select auth.uid()) in (user_low,user_high));
create policy schedules_read on public.schedules for select to authenticated using(owner_id=(select auth.uid()) or (visibility='friends' and public.are_friends(owner_id)));
create policy schedules_update on public.schedules for update to authenticated using(owner_id=(select auth.uid())) with check(owner_id=(select auth.uid()));
create policy schedules_delete on public.schedules for delete to authenticated using(owner_id=(select auth.uid()));
-- Parent SELECT already enforces accepted friendship + visibility; no recursive lookup.
create policy courses_read on public.courses for select to authenticated using(exists(select 1 from public.schedules s where s.id=schedule_id));
create policy meetings_read on public.meetings for select to authenticated using(exists(select 1 from public.courses c where c.id=course_id));

create function public.search_profiles(query text) returns table(id uuid, display_name text, username text, avatar_url text)
language sql stable security definer set search_path = '' as $$
 select p.id,p.display_name,p.username,p.avatar_url from public.profiles p
 where auth.uid() is not null and query ~ '^[a-zA-Z0-9_]{3,30}$' and p.discoverable
 and left(p.username,length(query))=lower(query) and p.id<>auth.uid() order by p.username limit 20;
$$;
create function public.send_friend_request(recipient uuid) returns uuid language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid(); request_id uuid;
begin
 if actor is null or recipient=actor then raise exception 'Invalid recipient' using errcode='42501'; end if;
 perform pg_advisory_xact_lock(hashtextextended(least(actor,recipient)::text || greatest(actor,recipient)::text,0));
 if not exists(select 1 from public.profiles where id=recipient and discoverable) then raise exception 'User not discoverable'; end if;
 if public.are_friends(recipient) then raise exception 'Already friends'; end if;
 if (select count(*) from public.friend_requests where sender_id=actor) >= 30 then raise exception 'Too many pending requests'; end if;
 insert into public.friend_requests(sender_id,recipient_id) values(actor,recipient) returning id into request_id;
 return request_id;
end; $$;
create function public.respond_friend_request(request_id uuid, accept boolean) returns void language plpgsql security definer set search_path = '' as $$
declare req public.friend_requests;
begin
 select * into req from public.friend_requests where id=request_id for update;
 if not found or req.recipient_id is distinct from auth.uid() then raise exception 'Only the recipient can respond' using errcode='42501'; end if;
 if accept then insert into public.friendships(user_low,user_high) values(least(req.sender_id,req.recipient_id),greatest(req.sender_id,req.recipient_id)) on conflict do nothing; end if;
 delete from public.friend_requests where id=request_id;
end; $$;

-- Transactional upsert: one schedule per owner/semester; replacement is explicit and keeps visibility.
-- Payload is untrusted even if the browser has already validated it.
create function public.import_schedule(payload jsonb, replace_existing boolean default false) returns uuid
language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid(); sid uuid; cid uuid; c jsonb; m jsonb; sd date; ed date; ms date; me date;
begin
 if actor is null then raise exception 'Authentication required' using errcode='42501'; end if;
 if octet_length(payload::text)>1048576 or jsonb_typeof(payload)<>'object' or (payload->>'version')::int is distinct from 1 then raise exception 'Invalid import'; end if;
 if jsonb_typeof(payload->'courses') is distinct from 'array' then raise exception 'Courses must be an array'; end if;
 if jsonb_array_length(payload->'courses') not between 1 and 80 then raise exception 'Expected 1–80 courses'; end if;
 if not exists(select 1 from pg_timezone_names where name=payload->>'timezone') then raise exception 'Invalid timezone'; end if;
 sd := (payload->>'startDate')::date; ed := (payload->>'endDate')::date;
 -- Serialize imports for this account, preventing races between replacement and first insert.
 perform 1 from public.profiles where id=actor for update;
 select id into sid from public.schedules where owner_id=actor and semester=payload->>'semester' for update;
 if sid is not null and replace_existing is not true then raise exception 'Semester already exists; confirm replacement'; end if;
 if sid is null and (select count(*) from public.schedules where owner_id=actor)>=20 then raise exception 'Maximum 20 semesters'; end if;
 insert into public.schedules(owner_id,title,semester,start_date,end_date,timezone)
 values(actor,payload->>'title',payload->>'semester',sd,ed,payload->>'timezone')
 on conflict(owner_id,semester) do update set title=excluded.title,start_date=excluded.start_date,end_date=excluded.end_date,timezone=excluded.timezone,imported_at=now()
 returning id into sid;
 delete from public.courses where schedule_id=sid;
 for c in select value from jsonb_array_elements(payload->'courses') loop
   if jsonb_typeof(c->'meetings') is distinct from 'array' then raise exception 'Meetings must be an array'; end if;
   if jsonb_array_length(c->'meetings') not between 1 and 50 then raise exception 'Expected 1–50 meetings'; end if;
   insert into public.courses(schedule_id,code,title,section) values(sid,c->>'code',c->>'title',coalesce(c->>'section','')) returning id into cid;
   for m in select value from jsonb_array_elements(c->'meetings') loop
     ms := (m->>'startDate')::date; me := (m->>'endDate')::date;
     if ms < sd or me > ed then raise exception 'Meeting outside semester'; end if;
     if (m->>'startTime') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' or (m->>'endTime') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then raise exception 'Invalid time'; end if;
     insert into public.meetings(course_id,meeting_type,weekdays,start_time,end_time,start_date,end_date,location,instructor,exceptions)
     values(cid,coalesce(m->>'type','Class'),array(select value::smallint from jsonb_array_elements_text(m->'weekdays')),
     (m->>'startTime')::time,(m->>'endTime')::time,ms,me,coalesce(m->>'location',''),coalesce(m->>'instructor',''),array(select value::date from jsonb_array_elements_text(coalesce(m->'exceptions','[]'::jsonb))));
   end loop;
 end loop;
 return sid;
end; $$;

-- Revoke Supabase's possible default grants, including dangerous non-RLS privileges such as TRUNCATE.
revoke all on public.profiles,public.friend_requests,public.friendships,public.schedules,public.courses,public.meetings from public,anon,authenticated;
grant select(id,display_name,username,avatar_url,discoverable,created_at,updated_at) on public.profiles to authenticated;
grant update(display_name,username,avatar_url,discoverable) on public.profiles to authenticated;
grant select,delete on public.friend_requests,public.friendships to authenticated;
grant select,delete on public.schedules to authenticated;
grant update(title,visibility) on public.schedules to authenticated;
grant select on public.courses,public.meetings to authenticated;
revoke execute on function public.touch_updated_at(),public.create_profile(),public.are_friends(uuid),public.search_profiles(text),public.send_friend_request(uuid),public.respond_friend_request(uuid,boolean),public.import_schedule(jsonb,boolean) from public,anon,authenticated;
grant execute on function public.are_friends(uuid),public.search_profiles(text),public.send_friend_request(uuid),public.respond_friend_request(uuid,boolean),public.import_schedule(jsonb,boolean) to authenticated;
