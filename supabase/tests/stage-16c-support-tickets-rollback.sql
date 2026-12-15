reset role;
savepoint qa_support;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
do $$declare t uuid:=gen_random_uuid();m uuid:=gen_random_uuid();begin
 if public.overback_open_support_ticket(t,'QA support','QA first message',null) is distinct from t or public.overback_open_support_ticket(t,'QA support','QA first message',null) is distinct from t then raise exception 'support open replay';end if;
 if public.overback_reply_support_ticket(t,m,'QA customer reply',false) is distinct from m or public.overback_reply_support_ticket(t,m,'QA customer reply',false) is distinct from m then raise exception 'support reply replay';end if;
 begin perform public.overback_reply_support_ticket(t,m,'QA changed reply',false);raise exception 'support changed replay';exception when invalid_parameter_value then null;end;
 begin perform public.overback_open_support_ticket(gen_random_uuid(),'QA foreign order','QA body',gen_random_uuid());raise exception 'support unknown order';exception when insufficient_privilege then null;end;
 begin perform public.overback_support_ticket_page(true,null,0);raise exception 'customer staff page';exception when insufficient_privilege then null;end;
 if jsonb_array_length(public.overback_support_ticket_page(false,'open',0))<>1 or jsonb_array_length(public.overback_support_ticket_thread(t,false)->'messages')<>2 then raise exception 'support customer list mismatch';end if;
 perform set_config('qa.support_id',t::text,true);
end$$;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000020","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000021"}',true);
do $$declare t uuid:=current_setting('qa.support_id')::uuid;begin
 if jsonb_array_length(public.overback_support_ticket_page(false,null,0))<>0 then raise exception 'foreign ticket list';end if;
 begin perform public.overback_support_ticket_thread(t,false);raise exception 'foreign thread';exception when insufficient_privilege then null;end;
 begin perform public.overback_reply_support_ticket(t,gen_random_uuid(),'QA denied',false);raise exception 'foreign reply';exception when insufficient_privilege then null;end;
 begin perform public.overback_close_support_ticket(t,false);raise exception 'foreign close';exception when insufficient_privilege then null;end;
 begin perform count(*) from overback_private.support_messages;raise exception 'private support table exposed';exception when insufficient_privilege then null;end;
end$$;
reset role;
update public.staff_memberships set role='admin',active=true where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $$declare t uuid:=current_setting('qa.support_id')::uuid;m uuid:=gen_random_uuid();begin
 if jsonb_array_length(public.overback_support_ticket_page(true,'open',0))<>1 then raise exception 'staff support queue';end if;
 if public.overback_reply_support_ticket(t,m,'QA staff reply',true) is distinct from m then raise exception 'staff reply';end if;
 if public.overback_close_support_ticket(t,true)<>'closed' or public.overback_close_support_ticket(t,true)<>'closed' then raise exception 'staff close replay';end if;
end$$;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
do $$declare t uuid:=current_setting('qa.support_id')::uuid;x jsonb;begin
 x:=public.overback_support_ticket_thread(t,false);
 if x->>'state'<>'closed' or jsonb_array_length(x->'messages')<>3 or x?'customer_id' or exists(select 1 from jsonb_array_elements(x->'messages') m where m?'actor_id') then raise exception 'support closed thread/privacy';end if;
 begin perform public.overback_reply_support_ticket(t,gen_random_uuid(),'QA late reply',false);raise exception 'closed reply';exception when invalid_parameter_value then null;end;
 for i in 1..5 loop perform public.overback_open_support_ticket(gen_random_uuid(),'QA support','QA new ticket',null);end loop;
 begin perform public.overback_open_support_ticket(gen_random_uuid(),'QA excess','QA new ticket',null);raise exception 'ticket cap';exception when invalid_parameter_value then if sqlerrm<>'support_ticket_limit' then raise;end if;end;
end$$;
reset role;
set local role anon;
do $$begin
 begin perform public.overback_support_ticket_page(false,null,0);raise exception 'anon support access';exception when insufficient_privilege then null;end;
end$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
do $support_test$ declare t uuid:=current_setting('qa.support_id')::uuid;a uuid:=auth.uid();begin
 if not public.overback_archive_own_support_ticket(a,t,true) then raise exception 'archive failed';end if;
 if not public.overback_archive_own_support_ticket(a,t,true) then raise exception 'archive replay failed';end if;
 if exists(select 1 from jsonb_array_elements(public.overback_support_ticket_page(false,null,0)) x where x->>'id'=t::text) then raise exception 'archive visible in active list';end if;
 if not exists(select 1 from jsonb_array_elements(public.overback_own_archived_support_page(a,0)) x where x->>'id'=t::text) then raise exception 'archive missing';end if;
 if jsonb_array_length(public.overback_support_ticket_thread(t,false)->'messages')<>3 then raise exception 'archive lost messages';end if;
 if public.overback_archive_own_support_ticket(a,t,false) then raise exception 'restore failed';end if;
 if jsonb_array_length(public.overback_own_archived_support_page(a,0))<>0 then raise exception 'restore still archived';end if;
 perform public.overback_archive_own_support_ticket(a,t,true);
end $support_test$;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000020","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000021"}',true);
do $support_test$ begin
 begin perform public.overback_archive_own_support_ticket(auth.uid(),current_setting('qa.support_id')::uuid,false);raise exception 'foreign archive allowed';exception when insufficient_privilege then null;end;
 if jsonb_array_length(public.overback_own_archived_support_page(auth.uid(),0))<>0 then raise exception 'foreign archive visible';end if;
end $support_test$;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $support_test$ begin
 if not exists(select 1 from jsonb_array_elements(public.overback_support_ticket_page(true,'closed',0)) x where x->>'id'=current_setting('qa.support_id')) then raise exception 'staff history hidden';end if;
end $support_test$;
reset role;
rollback to savepoint qa_support;
release savepoint qa_support;
