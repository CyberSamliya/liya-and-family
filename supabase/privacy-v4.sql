begin;
-- Privacy Notice version 4 (DRAFT for the owner's approval, 2026-12-31). Not installed anywhere yet.
-- Run once in the Supabase SQL editor after privacy-v3.sql, on the same day the version 4 notice is published.
-- Then run privacy-v4-test.sql. The daily clean-up from retention-schedule.sql picks up the new rule by itself.
--
-- 1. Parents agree once to version 4. Until they do, saving progress and linking devices waits, as with version 3.
-- 2. Registering needs only a nickname and a grade. The full name is optional, for certificates. Age is no longer asked.
--    Names and ages already stored stay as they are; a parent can change or remove them.
-- 3. A parent can correct their child's name, nickname, grade or age.
-- 4. After a parent agrees, the server can send one confirming email (supabase/functions/consent-message).
-- 5. A linked device stops working after 6 months without use.

create or replace function ewket_private.current_notice() returns text language sql immutable set search_path='' as $$select 'parent-notice-v4'::text$$;

-- 2. Fewer required details. Limits on length, grade and age still apply to what is entered.
alter table ewket_private.student_registration
 alter column real_name drop not null, alter column age_years drop not null, alter column age_recorded_at drop not null, alter column age_recorded_at drop default,
 add column consent_message_batch uuid, add column consent_message_tried_at timestamptz, add column consent_message_sent_at timestamptz;

create function ewket_private.check_details(p_real_name text,p_nickname text,p_grade text,p_age integer) returns void language plpgsql immutable set search_path='' as $$
begin
 if p_nickname is null or length(btrim(p_nickname)) not between 1 and 24 or p_grade is null or p_grade not in ('pre','k','1','2','3','4','5','6') then raise exception 'Nickname and grade are required';end if;
 if length(btrim(p_real_name))>120 then raise exception 'The name can have at most 120 letters';end if;
 if p_age not between 2 and 18 then raise exception 'Age must be from 2 to 18';end if;
end;$$;

create or replace function ewket_private.register_student(p_request_id uuid,p_real_name text,p_nickname text,p_grade text,p_age integer,p_parent_acknowledged boolean) returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=ewket_private.require_parent(); student uuid; code text;
begin
 if not coalesce((select registration_open from ewket_private.portal_settings where singleton),false) then raise exception 'Registration is not open: privacy and consent setup is being completed' using errcode='42501';end if;
 if p_request_id is null or p_parent_acknowledged is distinct from true then raise exception 'Parent acknowledgment required';end if;
 perform ewket_private.check_details(p_real_name,p_nickname,p_grade,p_age);
 perform pg_advisory_xact_lock(hashtextextended(actor::text,0));
 select student_uuid into student from ewket_private.registration_requests where parent_user_id=actor and request_id=p_request_id;
 if student is not null then select student_id into code from ewket_private.student_ids where id=student;return jsonb_build_object('student_id',code,'student_uuid',student);end if;
 if (select count(*) from ewket_private.student_registration where parent_user_id=actor)>=4 then raise exception 'Four students per parent account are supported';end if;
 insert into ewket_private.notice_acceptance(parent_user_id,version,accepted_at) values(actor,ewket_private.current_notice(),now())
  on conflict(parent_user_id) do update set version=excluded.version,accepted_at=excluded.accepted_at;
 insert into ewket_private.student_ids default values returning id,student_id into student,code;
 insert into ewket_private.student_registration(student_uuid,parent_user_id,real_name,nickname,grade,age_years,age_recorded_at,consent_notice_version,consent_recorded_at) values(student,actor,nullif(btrim(p_real_name),''),btrim(p_nickname),p_grade,p_age,case when p_age is not null then current_date end,ewket_private.current_notice(),now());
 insert into ewket_private.registration_requests values(actor,p_request_id,student);
 insert into ewket_private.registry_audit(actor_user_id,student_uuid,action) values(actor,student,'registered');
 return jsonb_build_object('student_id',code,'student_uuid',student);
end;$$;

create or replace function ewket_private.accept_notice(p_version text) returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=ewket_private.require_parent();
begin
 if p_version is distinct from ewket_private.current_notice() then raise exception 'Please reload the page to see the current Privacy Notice';end if;
 insert into ewket_private.notice_acceptance(parent_user_id,version,accepted_at) values(actor,p_version,now())
  on conflict(parent_user_id) do update set version=excluded.version,accepted_at=excluded.accepted_at;
 update ewket_private.student_registration set consent_notice_version=p_version,consent_recorded_at=now(),updated_at=now(),
  consent_message_batch=null,consent_message_tried_at=null,consent_message_sent_at=null where parent_user_id=actor;
 insert into ewket_private.registry_audit(actor_user_id,student_uuid,action)
  select actor,student_uuid,replace(p_version,'parent-notice-','notice_')||'_accepted' from ewket_private.student_registration where parent_user_id=actor;
 return ewket_private.notice_status();
end;$$;

-- The parent's list also shows when the confirming email was sent.
create or replace function ewket_private.my_students() returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=ewket_private.require_parent();
begin
 return coalesce((select jsonb_agg(jsonb_build_object('student_uuid',s.student_uuid,'student_id',i.student_id,'real_name',s.real_name,'nickname',s.nickname,'grade',s.grade,'age_years',s.age_years,'age_recorded_at',s.age_recorded_at,'public_recognition_consent',s.public_recognition_consent,'consent_message_sent_at',s.consent_message_sent_at) order by i.number) from ewket_private.student_registration s join ewket_private.student_ids i on i.id=s.student_uuid where s.parent_user_id=actor and i.retired_at is null),'[]'::jsonb);
end;$$;

-- 3. Corrections by the parent. An empty name or age removes it. Adding a name that was not there waits for version 4.
create function ewket_private.update_student(p_student uuid,p_real_name text,p_nickname text,p_grade text,p_age integer) returns void language plpgsql security definer set search_path='' as $$
declare sid uuid:=ewket_private.own_student(p_student); new_name text:=nullif(btrim(p_real_name),'');
begin
 perform ewket_private.check_details(p_real_name,p_nickname,p_grade,p_age);
 if new_name is not null and exists(select 1 from ewket_private.student_registration where student_uuid=sid and real_name is null) then perform ewket_private.require_current_notice(auth.uid());end if;
 update ewket_private.student_registration set real_name=new_name,nickname=btrim(p_nickname),grade=p_grade,
  age_recorded_at=case when p_age is null then null when p_age is distinct from age_years then current_date else age_recorded_at end,age_years=p_age,
  public_recognition_consent=public_recognition_consent and new_name is not null,
  public_recognition_consent_at=case when public_recognition_consent and new_name is null then now() else public_recognition_consent_at end,updated_at=now()
  where student_uuid=sid;
 insert into ewket_private.registry_audit(actor_user_id,student_uuid,action) values(auth.uid(),sid,'details_changed_by_parent');
end;$$;

create or replace function ewket_private.set_recognition_consent(p_student uuid,p_consent boolean) returns void language plpgsql security definer set search_path='' as $$
declare actor uuid:=ewket_private.require_parent();
begin
 if p_student is null or p_consent is null then raise exception 'Student and choice are required';end if;
 if p_consent and exists(select 1 from ewket_private.student_registration where student_uuid=p_student and parent_user_id=actor and real_name is null) then raise exception 'Add a name for certificates first';end if;
 update ewket_private.student_registration set public_recognition_consent=p_consent,public_recognition_consent_at=now(),updated_at=now()
  where student_uuid=p_student and parent_user_id=actor;
 if not found then raise exception 'Student not found';end if;
 insert into ewket_private.registry_audit(actor_user_id,student_uuid,action) values(actor,p_student,case when p_consent then 'recognition_consent_given' else 'recognition_consent_withdrawn' end);
end;$$;

-- 4. Confirming email. The signed-in parent's page asks the mail helper to send; the helper claims the message here with the
-- parent's own sign-in, sends it to that parent's own address, then marks it sent. A failed try can be repeated after 5 minutes.
create function ewket_private.consent_message_claim() returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=ewket_private.require_parent(); b uuid:=gen_random_uuid(); codes jsonb;
begin
 with claimed as (update ewket_private.student_registration set consent_message_batch=b,consent_message_tried_at=now()
   where parent_user_id=actor and consent_notice_version=ewket_private.current_notice() and consent_message_sent_at is null
    and (consent_message_tried_at is null or consent_message_tried_at<now()-interval '5 minutes') returning student_uuid)
 select jsonb_agg(i.student_id order by i.number) into codes from claimed c join ewket_private.student_ids i on i.id=c.student_uuid;
 if codes is null then return null;end if;
 return jsonb_build_object('batch',b,'email',(select email from auth.users where id=actor),'student_ids',codes,'notice',ewket_private.current_notice());
end;$$;
create function ewket_private.consent_message_sent(p_batch uuid) returns integer language plpgsql security definer set search_path='' as $$
declare n integer;
begin
 update ewket_private.student_registration set consent_message_sent_at=now() where consent_message_batch=p_batch and consent_message_sent_at is null;
 get diagnostics n=row_count;return n;
end;$$;

-- 5. Devices without use for 6 months, counted from the last save, or from linking if it never saved.
create function ewket_private.device_idle(p_last_used timestamptz,p_created timestamptz) returns boolean language sql stable set search_path='' as $$select coalesce(p_last_used,p_created)<now()-interval '6 months'$$;

create or replace function ewket_private.device_sync(p_key text,p_progress jsonb,p_checks jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare l record; a int:=0; b int:=0;
begin
 select d.* into l from ewket_private.device_links d join ewket_private.student_ids i on i.id=d.student_uuid
  where d.token_hash=ewket_private.key_hash(coalesce(p_key,'')) and d.revoked_at is null and not ewket_private.device_idle(d.last_used_at,d.created_at) and i.retired_at is null;
 if not found then raise exception 'This device is not linked' using errcode='42501';end if;
 perform ewket_private.require_current_notice(l.parent_user_id);
 if p_progress is not null and jsonb_typeof(p_progress)='array' and jsonb_array_length(p_progress)>0 then a:=ewket_private.merge_progress(l.student_uuid,p_progress);end if;
 if p_checks is not null and jsonb_typeof(p_checks)='array' and jsonb_array_length(p_checks)>0 then b:=ewket_private.merge_checks(l.student_uuid,p_checks);end if;
 update ewket_private.device_links set last_used_at=now() where id=l.id;
 return jsonb_build_object('lessons',a,'checks',b);
end;$$;

create or replace function ewket_private.student_devices(p_student uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare sid uuid:=ewket_private.own_student(p_student);
begin
 return coalesce((select jsonb_agg(jsonb_build_object('id',id,'created_at',created_at,'last_used_at',last_used_at) order by created_at desc) from ewket_private.device_links where student_uuid=sid and revoked_at is null and not ewket_private.device_idle(last_used_at,created_at)),'[]'::jsonb);
end;$$;

-- The daily clean-up from version 3, plus idle devices. They are deleted 30 days after they are unlinked, like any other.
create or replace function ewket_private.purge_expired() returns jsonb language plpgsql security definer set search_path='' as $$
declare p uuid; families int:=0; codes int; idle int; links int; fails int; audits int;
begin
 for p in
  select u.id from auth.users u
   where coalesce(u.last_sign_in_at,u.created_at)<now()-interval '24 months'
     and not exists(select 1 from ewket_private.administrators a where a.user_id=u.id)
     and not exists(select 1 from ewket_private.student_registration s join ewket_private.lesson_progress l on l.student_uuid=s.student_uuid where s.parent_user_id=u.id and l.updated_at>=now()-interval '24 months')
     and not exists(select 1 from ewket_private.student_registration s join ewket_private.practice_checks c on c.student_uuid=s.student_uuid where s.parent_user_id=u.id and c.saved_at>=now()-interval '24 months')
     and not exists(select 1 from ewket_private.device_links d where d.parent_user_id=u.id and d.last_used_at>=now()-interval '24 months')
     and not exists(select 1 from ewket_private.student_registration s where s.parent_user_id=u.id and s.created_at>=now()-interval '24 months')
 loop
  perform ewket_private.erase_family(p,'deleted_inactive_24_months',true);families:=families+1;
 end loop;
 delete from ewket_private.device_link_codes where expires_at<now()-interval '1 day' or used_at<now()-interval '1 day';get diagnostics codes=row_count;
 update ewket_private.device_links set revoked_at=now() where revoked_at is null and ewket_private.device_idle(last_used_at,created_at);get diagnostics idle=row_count;
 delete from ewket_private.device_links where revoked_at<now()-interval '30 days';get diagnostics links=row_count;
 delete from ewket_private.device_claim_failures where at<now()-interval '1 day';get diagnostics fails=row_count;
 delete from ewket_private.registry_audit where recorded_at<now()-interval '3 years';get diagnostics audits=row_count;
 return jsonb_build_object('families_deleted',families,'codes_deleted',codes,'idle_devices_unlinked',idle,'unlinked_devices_deleted',links,'failed_attempts_deleted',fails,'audit_entries_deleted',audits,'ran_at',now());
end;$$;

-- Website functions
create function public.ewket_update_student(p_student uuid,p_real_name text,p_nickname text,p_grade text,p_age integer) returns void language sql security invoker set search_path='' as $$select ewket_private.update_student(p_student,p_real_name,p_nickname,p_grade,p_age)$$;
create function public.ewket_consent_message_claim() returns jsonb language sql security invoker set search_path='' as $$select ewket_private.consent_message_claim()$$;
create function public.ewket_consent_message_sent(p_batch uuid) returns integer language sql security invoker set search_path='' as $$select ewket_private.consent_message_sent(p_batch)$$;

revoke all on function ewket_private.check_details(text,text,text,integer),ewket_private.update_student(uuid,text,text,text,integer),ewket_private.consent_message_claim(),ewket_private.consent_message_sent(uuid),ewket_private.device_idle(timestamptz,timestamptz),
 public.ewket_update_student(uuid,text,text,text,integer),public.ewket_consent_message_claim(),public.ewket_consent_message_sent(uuid) from public,anon,authenticated,service_role;
grant execute on function ewket_private.update_student(uuid,text,text,text,integer),ewket_private.consent_message_claim(),
 public.ewket_update_student(uuid,text,text,text,integer),public.ewket_consent_message_claim() to authenticated;
-- The mail helper's server key can do one thing here: mark a message as sent. It still cannot read any table.
grant usage on schema ewket_private to service_role;
grant execute on function ewket_private.consent_message_sent(uuid),public.ewket_consent_message_sent(uuid) to service_role;
commit;
