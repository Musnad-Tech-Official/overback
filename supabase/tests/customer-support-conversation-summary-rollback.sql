-- Run after conversation summary and notification proposals; rolled back.
reset role;
set constraints all immediate;
savepoint qa_support_summary;
set constraints all deferred;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
set local role authenticated;
do $test$ declare t uuid:=gen_random_uuid();v jsonb;begin
 perform public.overback_open_support_ticket(t,'QA summary','QA first message',null);
 v:=public.overback_own_support_conversation_summaries(array[t]);
 if v->0->>'last_message' is distinct from 'QA first message' or v->0->>'last_sender' is distinct from 'customer' or (v->0->>'unread_count')::int is distinct from 0 then raise exception 'initial summary mismatch';end if;
 perform set_config('qa.summary_ticket',t::text,true);
end $test$;
reset role;
update public.staff_memberships set role='admin',active=true where user_id='34050000-0000-4000-8000-000000000090';
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
set local role authenticated;
do $test$ declare m uuid:=gen_random_uuid();begin
 perform public.overback_reply_support_ticket(current_setting('qa.summary_ticket')::uuid,m,'QA staff message',true);
 perform set_config('qa.summary_reply',m::text,true);
end $test$;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000020","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000021"}',true);
do $test$ declare t uuid:=current_setting('qa.summary_ticket')::uuid;m uuid:=current_setting('qa.summary_reply')::uuid;begin
 begin perform public.overback_own_support_conversation_summaries(array[t]);raise exception 'foreign preview exposed';exception when insufficient_privilege then null;end;
 begin perform public.overback_acknowledge_support_replies(t,array[m]);raise exception 'foreign acknowledgment accepted';exception when insufficient_privilege then null;end;
end $test$;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
do $test$ declare t uuid:=current_setting('qa.summary_ticket')::uuid;m uuid:=current_setting('qa.summary_reply')::uuid;v jsonb;begin
 v:=public.overback_own_support_conversation_summaries(array[t]);
 if v->0->>'last_message' is distinct from 'QA staff message' or (v->0->>'unread_count')::int is distinct from 1 then raise exception 'unread summary mismatch';end if;
 begin perform public.overback_acknowledge_support_replies(t,array[t]);raise exception 'customer message acknowledged as staff';exception when insufficient_privilege then null;end;
 if not public.overback_acknowledge_support_replies(t,array[m]) or not public.overback_acknowledge_support_replies(t,array[m]) then raise exception 'ack replay';end if;
 if (public.overback_own_support_conversation_summaries(array[t])->0->>'unread_count')::int is distinct from 0 then raise exception 'ack not reflected';end if;
 if not exists(select 1 from jsonb_array_elements(public.overback_notification_inbox_filtered(0,'support',true)->'rows') n where n->>'event_key'='support:'||m::text and (n->>'is_read')::boolean) then raise exception 'notification not acknowledged';end if;
end $test$;
reset role;
rollback to savepoint qa_support_summary;
release savepoint qa_support_summary;
set constraints all deferred;
