reset role;
savepoint qa_operations_report;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
do $$declare k text;x jsonb;today date:=(now() at time zone 'Asia/Aden')::date;begin
 x:=public.overback_notification_inbox(0);
 if jsonb_array_length(x)<1 then raise exception 'own order notifications missing';end if;
 k:=x->0->>'event_key';
 if x->0->>'is_read'<>'false' or not public.overback_read_notification(k) or not public.overback_read_notification(k) then raise exception 'notification acknowledgement failed';end if;
 if not exists(select 1 from jsonb_array_elements(public.overback_notification_inbox(0)) e where e->>'event_key'=k and e->>'is_read'='true') then raise exception 'notification read not persisted';end if;
 perform set_config('qa.notification_key',k,true);
 begin perform public.overback_store_overview(today,today);raise exception 'customer overview exposed';exception when insufficient_privilege then null;end;
 begin perform public.overback_order_operations_report(today,today);raise exception 'customer report exposed';exception when insufficient_privilege then null;end;
end$$;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000020","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000021"}',true);
do $$begin
 if exists(select 1 from jsonb_array_elements(public.overback_notification_inbox(0)) e where e->>'event_key'=current_setting('qa.notification_key')) then raise exception 'foreign notification exposed';end if;
 begin perform public.overback_read_notification(current_setting('qa.notification_key'));raise exception 'foreign notification read';exception when insufficient_privilege then null;end;
 begin perform count(*) from overback_private.customer_notification_reads;raise exception 'direct acknowledgement read';exception when insufficient_privilege then null;end;
end$$;
reset role;
update public.staff_memberships set role='admin',active=true where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $$declare today date:=(now() at time zone 'Asia/Aden')::date;x jsonb;begin
 x:=public.overback_store_overview(today,today);
 if x->'report' is distinct from public.overback_order_operations_report(today,today) then raise exception 'summary diverged';end if;
 if not exists(select 1 from jsonb_array_elements(x->'trend') d where d->>'day'=today::text and d->>'currency_code'='YER' and (d->>'delivered_gross')::numeric=0) then raise exception 'cancelled orders must not be counted as sales';end if;
 begin perform public.overback_store_overview(today-90,today);raise exception 'unbounded overview';exception when invalid_parameter_value then null;end;
 x:=x->'report';
 if not exists(select 1 from jsonb_array_elements(x->'rows') e where e->>'currency_code'='YER' and e->>'status'='cancelled' and e->>'payment_method'='cash_on_delivery' and (e->>'order_count')::bigint>=1 and (e->>'gross_order_value')::numeric>=25500) then raise exception 'report cancelled order missing';end if;
 begin perform public.overback_order_operations_report(today-90,today);raise exception 'unbounded report accepted';exception when invalid_parameter_value then null;end;
end$$;
-- Staff reply contributes a real notification, not a client-invented row.
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
do $$declare t uuid:=gen_random_uuid();begin
 perform public.overback_open_support_ticket(t,'QA inbox','QA support message',null);
 perform set_config('qa.inbox_ticket',t::text,true);
end$$;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $$declare m uuid:=gen_random_uuid();begin
 perform public.overback_reply_support_ticket(current_setting('qa.inbox_ticket')::uuid,m,'QA staff answer',true);
 perform set_config('qa.support_notification','support:'||m::text,true);
end$$;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
do $$begin
 if not exists(select 1 from jsonb_array_elements(public.overback_notification_inbox(0)) e where e->>'event_key'=current_setting('qa.support_notification') and e->>'kind'='support' and e->>'target_id'=current_setting('qa.inbox_ticket') and not(e?'body') and not(e?'actor_id')) then raise exception 'support notification missing or unsafe';end if;
 if not public.overback_read_notification(current_setting('qa.support_notification')) then raise exception 'support acknowledgement failed';end if;
end$$;
-- Run after the stage 17 inbox fixture and proposal, within its savepoint.
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
do $$declare actor uuid:='38000000-0000-4000-8000-000000000010';k text:=current_setting('qa.support_notification');begin
 if not public.overback_read_all_notifications(actor) then raise exception 'read all failed';end if;
 if exists(select 1 from jsonb_array_elements(public.overback_notification_inbox(0)) e where e->>'is_read'='false') then raise exception 'unread remains';end if;
 if not public.overback_hide_notification(actor,k) or not public.overback_hide_notification(actor,k) then raise exception 'hide replay failed';end if;
 if exists(select 1 from jsonb_array_elements(public.overback_notification_inbox(0)) e where e->>'event_key'=k) then raise exception 'hidden event remains';end if;
 perform public.overback_read_all_notifications(actor);
 if exists(select 1 from jsonb_array_elements(public.overback_notification_inbox(0)) e where e->>'event_key'=k) then raise exception 'bulk read restored hidden event';end if;
 begin perform public.overback_hide_notification(actor,'support:ffffffff-ffff-4fff-8fff-ffffffffffff');raise exception 'foreign notification accepted';exception when insufficient_privilege then null;end;
 begin perform public.overback_read_all_notifications('38000000-0000-4000-8000-000000000020');raise exception 'wrong actor accepted';exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000020","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000021"}',true);
do $$begin
 begin perform public.overback_hide_notification('38000000-0000-4000-8000-000000000020',current_setting('qa.support_notification'));raise exception 'foreign hide accepted';exception when insufficient_privilege then null;end;
end $$;

reset role;
set local role anon;
do $$begin
 begin perform public.overback_read_all_notifications('38000000-0000-4000-8000-000000000010');raise exception 'anonymous bulk read accepted';exception when insufficient_privilege then null;end;
 begin perform public.overback_notification_inbox(0);raise exception 'anonymous notification exposed';exception when insufficient_privilege then null;end;
 begin perform public.overback_order_operations_report(current_date,current_date);raise exception 'anonymous report exposed';exception when insufficient_privilege then null;end;
end$$;
reset role;
rollback to savepoint qa_operations_report;
release savepoint qa_operations_report;
