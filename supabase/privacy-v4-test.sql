begin;
-- Test for privacy-v4.sql with two fictional families. Everything is rolled back at the end.
-- Expected result: the last result shows test_users_left = 0.
insert into auth.users(id,email,email_confirmed_at,is_anonymous,created_at,last_sign_in_at) values
 ('11111111-1111-4111-8111-111111111111','parent-a@example.invalid',now(),false,now(),now()),
 ('22222222-2222-4222-8222-222222222222','parent-b@example.invalid',now(),false,now(),now());
insert into auth.sessions(id,user_id,created_at,updated_at) values
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','11111111-1111-4111-8111-111111111111',now(),now()),
 ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','22222222-2222-4222-8222-222222222222',now(),now());
update ewket_private.portal_settings set registration_open=true where singleton;
create temporary table t(k text primary key,v text);
grant all on t to authenticated,anon,service_role;

-- Family A registers with only a nickname and a grade. No name and no age are stored.
select set_config('request.jwt.claims','{"sub":"11111111-1111-4111-8111-111111111111","session_id":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","aal":"aal1","role":"authenticated"}',true);
set local role authenticated;
do $$declare a jsonb; s jsonb; r uuid:=gen_random_uuid();
begin
 if public.ewket_notice_status()->>'current'<>'parent-notice-v4' then raise exception 'Notice version 4 is not current';end if;
 a:=public.ewket_register_student(r,null,' Fox ','3',null,true);
 if public.ewket_register_student(r,null,'Fox','3',null,true)<>a then raise exception 'The same request made a second child';end if;
 s:=public.ewket_my_students()->0;
 if s->>'nickname'<>'Fox' or s->>'real_name' is not null or s->>'age_years' is not null or s->>'age_recorded_at' is not null then raise exception 'Unexpected details stored: %',s;end if;
 if not (public.ewket_notice_status()->>'accepted')::boolean then raise exception 'Registering should record version 4';end if;
 insert into t values('sid_a',a->>'student_uuid'),('ew_a',a->>'student_id');
 begin perform public.ewket_register_student(gen_random_uuid(),null,'  ','3',null,true);raise exception 'Blank nickname accepted';exception when raise_exception then if sqlerrm<>'Nickname and grade are required' then raise;end if;end;
 begin perform public.ewket_register_student(gen_random_uuid(),null,'Owl','9',null,true);raise exception 'Bad grade accepted';exception when raise_exception then if sqlerrm<>'Nickname and grade are required' then raise;end if;end;
 begin perform public.ewket_register_student(gen_random_uuid(),null,'Owl','3',40,true);raise exception 'Bad age accepted';exception when raise_exception then if sqlerrm<>'Age must be from 2 to 18' then raise;end if;end;
 begin perform public.ewket_register_student(gen_random_uuid(),repeat('x',121),'Owl','3',null,true);raise exception 'Long name accepted';exception when raise_exception then if sqlerrm<>'The name can have at most 120 letters' then raise;end if;end;
 begin perform public.ewket_register_student(gen_random_uuid(),null,'Owl','3',null,false);raise exception 'Registered without agreement';exception when raise_exception then if sqlerrm<>'Parent acknowledgment required' then raise;end if;end;
end;$$;

-- Family A corrects the details, adds a name for a certificate, then takes the name away again.
do $$declare sid uuid:=(select v from t where k='sid_a')::uuid; s jsonb;
begin
 begin perform public.ewket_set_recognition_consent(sid,true);raise exception 'Recognition allowed without a name';exception when raise_exception then if sqlerrm<>'Add a name for certificates first' then raise;end if;end;
 perform public.ewket_update_student(sid,' Fictional Child A ','Falcon','4',9);
 s:=public.ewket_my_students()->0;
 if s->>'real_name'<>'Fictional Child A' or s->>'nickname'<>'Falcon' or s->>'grade'<>'4' or (s->>'age_years')::int<>9 then raise exception 'Correction not saved: %',s;end if;
 if s->>'student_id'<>(select v from t where k='ew_a') then raise exception 'The student number changed';end if;
 perform public.ewket_set_recognition_consent(sid,true);
 begin perform public.ewket_update_student(sid,null,'','4',null);raise exception 'Blank nickname saved';exception when raise_exception then if sqlerrm<>'Nickname and grade are required' then raise;end if;end;
 perform public.ewket_update_student(sid,'   ','Falcon','4',null);
 s:=public.ewket_my_students()->0;
 if s->>'real_name' is not null or s->>'age_years' is not null then raise exception 'Name or age not removed: %',s;end if;
 if (s->>'public_recognition_consent')::boolean then raise exception 'Recognition stayed on without a name';end if;
end;$$;
reset role;
do $$begin if (select count(*) from ewket_private.registry_audit where student_uuid=(select v from t where k='sid_a')::uuid and action='details_changed_by_parent')<>2 then raise exception 'Corrections not recorded';end if;end;$$;

-- Family B, and visitors who are not signed in, cannot change Family A's child or see the message list.
select set_config('request.jwt.claims','{"sub":"22222222-2222-4222-8222-222222222222","session_id":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb","aal":"aal2","role":"authenticated"}',true);
set local role authenticated;
do $$declare c jsonb;begin
 begin perform public.ewket_update_student((select v from t where k='sid_a')::uuid,'Intruder','Intruder','3',null);raise exception 'Other family changed a child';exception when raise_exception then if sqlerrm<>'Student not found' then raise;end if;end;
 c:=public.ewket_consent_message_claim();
 if c is not null then raise exception 'Other family got a message to send: %',c;end if;
end;$$;
reset role;
select set_config('request.jwt.claims','{"role":"anon"}',true);
set local role anon;
do $$begin
 begin perform public.ewket_update_student((select v from t where k='sid_a')::uuid,'X','X','3',null);raise exception 'Visitor changed a child';exception when insufficient_privilege then null;end;
 begin perform public.ewket_consent_message_claim();raise exception 'Visitor claimed a message';exception when insufficient_privilege then null;end;
 begin perform public.ewket_consent_message_sent(gen_random_uuid());raise exception 'Visitor marked a message';exception when insufficient_privilege then null;end;
end;$$;
reset role;

-- Confirming message: one claim holds the parent's own address and student numbers only, and only the server can mark it sent.
select set_config('request.jwt.claims','{"sub":"11111111-1111-4111-8111-111111111111","session_id":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","aal":"aal1","role":"authenticated"}',true);
set local role authenticated;
do $$declare c jsonb;
begin
 if public.ewket_my_students()->0->>'consent_message_sent_at' is not null then raise exception 'Message shown as sent too early';end if;
 c:=public.ewket_consent_message_claim();
 if c->>'email'<>'parent-a@example.invalid' or c->'student_ids'<>jsonb_build_array((select v from t where k='ew_a')) or c->>'notice'<>'parent-notice-v4' then raise exception 'Wrong message details: %',c;end if;
 if exists(select 1 from jsonb_object_keys(c) k where k not in('batch','email','student_ids','notice')) then raise exception 'The message holds more than it needs: %',c;end if;
 if public.ewket_consent_message_claim() is not null then raise exception 'The same message was handed out twice';end if;
 begin perform public.ewket_consent_message_sent((c->>'batch')::uuid);raise exception 'A parent marked the message as sent';exception when insufficient_privilege then null;end;
 insert into t values('batch',c->>'batch');
end;$$;
reset role;
-- If sending failed, it can be tried again after 5 minutes. The first attempt then no longer counts.
update ewket_private.student_registration set consent_message_tried_at=now()-interval '6 minutes' where student_uuid=(select v from t where k='sid_a')::uuid;
set local role authenticated;
do $$declare c jsonb;begin c:=public.ewket_consent_message_claim();if c is null then raise exception 'No second try';end if;insert into t values('batch2',c->>'batch');end;$$;
reset role;
set local role service_role;
do $$begin
 if public.ewket_consent_message_sent((select v from t where k='batch')::uuid)<>0 then raise exception 'An old attempt was marked';end if;
 if public.ewket_consent_message_sent((select v from t where k='batch2')::uuid)<>1 then raise exception 'The message was not marked';end if;
 begin perform 1 from ewket_private.student_registration;raise exception 'The mail helper can read the registry';exception when insufficient_privilege then null;end;
 begin perform ewket_private.erase_student(gen_random_uuid(),gen_random_uuid(),'x');raise exception 'The mail helper can delete';exception when insufficient_privilege then null;end;
end;$$;
reset role;
update ewket_private.student_registration set consent_message_tried_at=now()-interval '6 minutes';
set local role authenticated;
do $$begin
 if public.ewket_my_students()->0->>'consent_message_sent_at' is null then raise exception 'Sent time not shown to the parent';end if;
 if public.ewket_consent_message_claim() is not null then raise exception 'A sent message was handed out again';end if;
end;$$;
reset role;

-- A family from version 3 keeps its data but must agree again. Agreeing asks for a new confirming message.
insert into ewket_private.notice_acceptance values('11111111-1111-4111-8111-111111111111','parent-notice-v3',now()) on conflict(parent_user_id) do update set version=excluded.version;
set local role authenticated;
do $$declare sid uuid:=(select v from t where k='sid_a')::uuid; c jsonb;
begin
 begin perform public.ewket_sync_progress(sid,'[]'::jsonb);raise exception 'Saved before agreeing to version 4';exception when raise_exception then if sqlerrm not like 'Please review and agree%' then raise;end if;end;
 begin perform public.ewket_update_student(sid,'New Name','Falcon','4',null);raise exception 'New name stored before agreeing';exception when raise_exception then if sqlerrm not like 'Please review and agree%' then raise;end if;end;
 perform public.ewket_update_student(sid,null,'Hawk','4',null); -- correcting or removing never waits
 perform public.ewket_accept_notice('parent-notice-v4');
 c:=public.ewket_consent_message_claim();
 if c is null then raise exception 'Agreeing again did not ask for a message';end if;
 insert into t values('code',public.ewket_create_device_code(sid));
end;$$;
reset role;
do $$begin if not exists(select 1 from ewket_private.registry_audit where action='notice_v4_accepted') then raise exception 'Agreement recorded under the wrong version';end if;end;$$;

-- A linked device stops after 6 months without use, and the daily clean-up unlinks it.
select set_config('request.jwt.claims','{"role":"anon"}',true);
set local role anon;
do $$declare r jsonb;begin r:=public.ewket_claim_device_code((select v from t where k='code'));insert into t values('key',r->>'device_key');perform public.ewket_device_sync(r->>'device_key','[]'::jsonb,'[]'::jsonb);end;$$;
reset role;
update ewket_private.device_links set last_used_at=now()-interval '5 months',created_at=now()-interval '12 months';
do $$begin if (ewket_private.purge_expired()->>'idle_devices_unlinked')::int<>0 then raise exception 'A device in use was unlinked';end if;end;$$;
set local role anon;
do $$begin perform public.ewket_device_sync((select v from t where k='key'),'[]'::jsonb,'[]'::jsonb);end;$$;
reset role;
update ewket_private.device_links set last_used_at=now()-interval '6 months 1 day';
set local role anon;
do $$begin begin perform public.ewket_device_sync((select v from t where k='key'),'[]'::jsonb,'[]'::jsonb);raise exception 'An idle device still saved';exception when insufficient_privilege then null;end;end;$$;
reset role;
select set_config('request.jwt.claims','{"sub":"11111111-1111-4111-8111-111111111111","session_id":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","aal":"aal1","role":"authenticated"}',true);
set local role authenticated;
do $$begin if public.ewket_student_devices((select v from t where k='sid_a')::uuid)<>'[]'::jsonb then raise exception 'An idle device is still listed';end if;end;$$;
reset role;
-- A device that was linked but never used counts from the day it was linked.
update ewket_private.device_links set last_used_at=null,created_at=now()-interval '7 months';
do $$begin
 if (ewket_private.purge_expired()->>'idle_devices_unlinked')::int<>1 then raise exception 'Idle device not unlinked';end if;
 if (select revoked_at from ewket_private.device_links) is null then raise exception 'Idle device has no unlink date';end if;
 update ewket_private.device_links set revoked_at=now()-interval '31 days';
 if (ewket_private.purge_expired()->>'unlinked_devices_deleted')::int<>1 then raise exception 'Old device not deleted';end if;
end;$$;

-- Deleting still removes everything.
set local role authenticated;
do $$begin perform public.ewket_delete_student((select v from t where k='sid_a')::uuid,(select v from t where k='ew_a'));if public.ewket_my_students()<>'[]'::jsonb then raise exception 'Child not deleted';end if;end;$$;
reset role;
rollback;
select (select count(*) from auth.users where email like 'parent-_@example.invalid') as test_users_left;
