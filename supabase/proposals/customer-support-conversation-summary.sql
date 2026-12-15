-- Candidate: derive own conversation preview and read state from existing support messages and notification acknowledgements.
create function overback_private.own_support_conversation_summaries(p_ids uuid[])
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
declare actor uuid:=auth.uid();
begin
 if actor is null or not overback_private.checkout_customer() then raise exception 'support_access_denied' using errcode='42501';end if;
 if p_ids is null or cardinality(p_ids)>20 or array_position(p_ids,null) is not null then raise exception 'invalid_support_page' using errcode='22023';end if;
 if exists(select 1 from unnest(p_ids) i(id) where not exists(select 1 from overback_private.support_tickets t where t.id=i.id and t.customer_id=actor)) then raise exception 'support_access_denied' using errcode='42501';end if;
 return coalesce((select jsonb_agg(jsonb_build_object('ticket_id',t.id,'last_message',left(m.body,160),'last_sender',m.sender,'last_at',m.created_at,'unread_count',(select count(*) from overback_private.support_messages x where x.ticket_id=t.id and x.sender='staff' and x.created_at>=statement_timestamp()-interval '90 days' and not exists(select 1 from overback_private.customer_notification_reads r where r.customer_id=actor and r.event_key='support:'||x.id::text))))
 from overback_private.support_tickets t left join lateral(select body,sender,created_at from overback_private.support_messages where ticket_id=t.id order by created_at desc,id desc limit 1)m on true where t.customer_id=actor and t.id=any(p_ids)),'[]'::jsonb);
end $fn$;
create function overback_private.acknowledge_support_replies(p_ticket uuid,p_messages uuid[])
returns boolean language plpgsql volatile security definer set search_path='' as $fn$
declare actor uuid:=auth.uid();
begin
 if actor is null or not overback_private.checkout_customer() or not exists(select 1 from overback_private.support_tickets t where t.id=p_ticket and t.customer_id=actor) then raise exception 'support_access_denied' using errcode='42501';end if;
 if p_messages is null or cardinality(p_messages)>100 or array_position(p_messages,null) is not null then raise exception 'invalid_support_message' using errcode='22023';end if;
 if exists(select 1 from unnest(p_messages) i(id) where not exists(select 1 from overback_private.support_messages m where m.id=i.id and m.ticket_id=p_ticket and m.sender='staff')) then raise exception 'support_access_denied' using errcode='42501';end if;
 insert into overback_private.customer_notification_reads(customer_id,event_key)
 select actor,'support:'||m.id::text from overback_private.support_messages m where m.ticket_id=p_ticket and m.id=any(p_messages) and m.sender='staff' and m.created_at>=statement_timestamp()-interval '90 days' on conflict do nothing;
 return true;
end $fn$;
create function public.overback_own_support_conversation_summaries(p_ids uuid[]) returns jsonb language sql stable security invoker set search_path='' as $fn$ select overback_private.own_support_conversation_summaries(p_ids) $fn$;
create function public.overback_acknowledge_support_replies(p_ticket uuid,p_messages uuid[]) returns boolean language sql volatile security invoker set search_path='' as $fn$ select overback_private.acknowledge_support_replies(p_ticket,p_messages) $fn$;
revoke all on function overback_private.own_support_conversation_summaries(uuid[]),overback_private.acknowledge_support_replies(uuid,uuid[]),public.overback_own_support_conversation_summaries(uuid[]),public.overback_acknowledge_support_replies(uuid,uuid[]) from public,anon,authenticated;
grant execute on function overback_private.own_support_conversation_summaries(uuid[]),overback_private.acknowledge_support_replies(uuid,uuid[]),public.overback_own_support_conversation_summaries(uuid[]),public.overback_acknowledge_support_replies(uuid,uuid[]) to authenticated;
