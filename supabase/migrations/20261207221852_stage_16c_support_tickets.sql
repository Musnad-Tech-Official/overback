-- Private customer support; text only, no payment/stock/account changes.
create table overback_private.support_tickets(
 id uuid primary key,customer_id uuid not null references auth.users(id) on delete restrict,
 order_id uuid references public.customer_orders(id) on delete restrict,
 subject text not null check(char_length(subject) between 3 and 120),
 state text not null default 'open' check(state in('open','closed')),
 created_at timestamptz not null default clock_timestamp(),updated_at timestamptz not null default clock_timestamp(),
 closed_at timestamptz,closed_by uuid,
 check((state='closed')=(closed_at is not null and closed_by is not null))
);
create table overback_private.support_messages(
 id uuid primary key,ticket_id uuid not null references overback_private.support_tickets(id) on delete restrict,
 actor_id uuid not null references auth.users(id) on delete restrict,
 sender text not null check(sender in('customer','staff')),
 body text not null check(char_length(body) between 3 and 2000),
 created_at timestamptz not null default clock_timestamp()
);
alter table overback_private.support_tickets enable row level security;
alter table overback_private.support_messages enable row level security;
revoke all on overback_private.support_tickets,overback_private.support_messages from public,anon,authenticated;
create index support_customer_page_idx on overback_private.support_tickets(customer_id,updated_at desc,id desc);
create index support_staff_page_idx on overback_private.support_tickets(state,updated_at desc,id desc);
create index support_thread_idx on overback_private.support_messages(ticket_id,created_at,id);
create function overback_private.support_staff()
returns boolean language sql stable security definer set search_path='' as $fn$
 select overback_private.checkout_customer() and exists(select 1 from public.staff_memberships where user_id=auth.uid() and active and role in ('owner','admin'))
$fn$;
revoke all on function overback_private.support_staff() from public,anon,authenticated;
create function overback_private.support_message_immutable()
returns trigger language plpgsql security invoker set search_path='' as $fn$
begin raise exception 'support_message_immutable' using errcode='23514';end $fn$;
revoke all on function overback_private.support_message_immutable() from public,anon,authenticated;
create trigger support_message_immutable before update or delete on overback_private.support_messages for each row execute function overback_private.support_message_immutable();

create function overback_private.open_support_ticket(p_id uuid,p_subject text,p_body text,p_order uuid)
returns uuid language plpgsql volatile security definer set search_path='' as $fn$
declare actor uuid:=auth.uid();s text:=btrim(p_subject);b text:=btrim(p_body);t overback_private.support_tickets%rowtype;
begin
 if not overback_private.checkout_customer() then raise exception 'support_access_denied' using errcode='42501';end if;
 if p_id is null or s is null or b is null or char_length(s) not between 3 and 120 or char_length(b) not between 3 and 2000 then raise exception 'invalid_support_message' using errcode='22023';end if;
 if current_setting('transaction_isolation')<>'read committed' then raise exception 'support_requires_read_committed' using errcode='25000';end if;
 perform pg_advisory_xact_lock(hashtextextended(actor::text,847202));
 select * into t from overback_private.support_tickets where id=p_id;
 if found then
  if t.customer_id is distinct from actor then raise exception 'support_access_denied' using errcode='42501';end if;
  if t.subject is distinct from s or t.order_id is distinct from p_order or not exists(select 1 from overback_private.support_messages m where m.id=p_id and m.ticket_id=t.id and m.actor_id=actor and m.body=b) then raise exception 'support_request_conflict' using errcode='22023';end if;
  return t.id;
 end if;
 if p_order is not null and not exists(select 1 from public.customer_orders where id=p_order and customer_id=actor) then raise exception 'support_access_denied' using errcode='42501';end if;
 if (select count(*) from overback_private.support_tickets where customer_id=actor and state='open')>=5 or (select count(*) from overback_private.support_tickets where customer_id=actor and created_at>clock_timestamp()-interval '24 hours')>=10 then raise exception 'support_ticket_limit' using errcode='22023';end if;
 insert into overback_private.support_tickets(id,customer_id,order_id,subject) values(p_id,actor,p_order,s);
 insert into overback_private.support_messages(id,ticket_id,actor_id,sender,body) values(p_id,p_id,actor,'customer',b);
 return p_id;
end $fn$;
create function overback_private.reply_support_ticket(p_ticket uuid,p_id uuid,p_body text,p_staff boolean)
returns uuid language plpgsql volatile security definer set search_path='' as $fn$
declare actor uuid:=auth.uid();b text:=btrim(p_body);t overback_private.support_tickets%rowtype;old overback_private.support_messages%rowtype;kind text;
begin
 if not overback_private.checkout_customer() or p_staff is null or (p_staff and not overback_private.support_staff()) then raise exception 'support_access_denied' using errcode='42501';end if;
 if current_setting('transaction_isolation')<>'read committed' then raise exception 'support_requires_read_committed' using errcode='25000';end if;
 if p_ticket is null or p_id is null or b is null or char_length(b) not between 3 and 2000 then raise exception 'invalid_support_message' using errcode='22023';end if;
 select * into t from overback_private.support_tickets where id=p_ticket and (p_staff or customer_id=actor) for update;
 if not found then raise exception 'support_access_denied' using errcode='42501';end if;
 kind:=case when p_staff then 'staff' else 'customer' end;
 select * into old from overback_private.support_messages where id=p_id;
 if found then
  if old.ticket_id is distinct from t.id or old.actor_id is distinct from actor or old.body is distinct from b or old.sender is distinct from kind then raise exception 'support_request_conflict' using errcode='22023';end if;
  return old.id;
 end if;
 if t.state<>'open' then raise exception 'support_ticket_closed' using errcode='22023';end if;
 if (select count(*) from overback_private.support_messages where ticket_id=t.id)>=100 then raise exception 'support_message_limit' using errcode='22023';end if;
 insert into overback_private.support_messages(id,ticket_id,actor_id,sender,body) values(p_id,t.id,actor,kind,b);
 update overback_private.support_tickets set updated_at=clock_timestamp() where id=t.id;
 return p_id;
end $fn$;
create function overback_private.close_support_ticket(p_ticket uuid,p_staff boolean)
returns text language plpgsql volatile security definer set search_path='' as $fn$
declare actor uuid:=auth.uid();t overback_private.support_tickets%rowtype;
begin
 if not overback_private.checkout_customer() or p_staff is null or (p_staff and not overback_private.support_staff()) then raise exception 'support_access_denied' using errcode='42501';end if;
 select * into t from overback_private.support_tickets where id=p_ticket and (p_staff or customer_id=actor) for update;
 if not found then raise exception 'support_access_denied' using errcode='42501';end if;
 if t.state='open' then update overback_private.support_tickets set state='closed',closed_at=clock_timestamp(),closed_by=actor,updated_at=clock_timestamp() where id=t.id;end if;
 return 'closed';
end $fn$;
create function overback_private.support_ticket_page(p_staff boolean,p_state text,p_page integer)
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
declare out_rows jsonb;
begin
 if not overback_private.checkout_customer() or p_staff is null or (p_staff and not overback_private.support_staff()) then raise exception 'support_access_denied' using errcode='42501';end if;
 if p_page is null or p_page not between 0 and 10000 or (p_state is not null and p_state not in('open','closed')) then raise exception 'invalid_support_page' using errcode='22023';end if;
 select coalesce(jsonb_agg(to_jsonb(q) order by q.updated_at desc,q.id desc),'[]'::jsonb) into out_rows from (
 select t.id,t.order_id,t.subject,t.state,t.created_at,t.updated_at from overback_private.support_tickets t
 where (p_staff or t.customer_id=auth.uid()) and (p_state is null or t.state=p_state)
 order by t.updated_at desc,t.id desc limit 21 offset p_page*20)q;
 return out_rows;
end $fn$;
create function overback_private.support_ticket_thread(p_ticket uuid,p_staff boolean)
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
declare t overback_private.support_tickets%rowtype;m jsonb;
begin
 if not overback_private.checkout_customer() or p_staff is null or (p_staff and not overback_private.support_staff()) then raise exception 'support_access_denied' using errcode='42501';end if;
 select * into t from overback_private.support_tickets where id=p_ticket and (p_staff or customer_id=auth.uid());
 if not found then raise exception 'support_access_denied' using errcode='42501';end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',x.id,'sender',x.sender,'body',x.body,'created_at',x.created_at) order by x.created_at,x.id),'[]'::jsonb) into m from overback_private.support_messages x where ticket_id=t.id;
 return jsonb_build_object('id',t.id,'order_id',t.order_id,'subject',t.subject,'state',t.state,'created_at',t.created_at,'updated_at',t.updated_at,'messages',m);
end $fn$;
create function public.overback_open_support_ticket(p_id uuid,p_subject text,p_body text,p_order uuid default null)
returns uuid language sql volatile security invoker set search_path='' as $fn$ select overback_private.open_support_ticket(p_id,p_subject,p_body,p_order) $fn$;
create function public.overback_reply_support_ticket(p_ticket uuid,p_id uuid,p_body text,p_staff boolean default false)
returns uuid language sql volatile security invoker set search_path='' as $fn$ select overback_private.reply_support_ticket(p_ticket,p_id,p_body,p_staff) $fn$;
create function public.overback_close_support_ticket(p_ticket uuid,p_staff boolean default false)
returns text language sql volatile security invoker set search_path='' as $fn$ select overback_private.close_support_ticket(p_ticket,p_staff) $fn$;
create function public.overback_support_ticket_page(p_staff boolean default false,p_state text default null,p_page integer default 0)
returns jsonb language sql stable security invoker set search_path='' as $fn$ select overback_private.support_ticket_page(p_staff,p_state,p_page) $fn$;
create function public.overback_support_ticket_thread(p_ticket uuid,p_staff boolean default false)
returns jsonb language sql stable security invoker set search_path='' as $fn$ select overback_private.support_ticket_thread(p_ticket,p_staff) $fn$;
revoke all on function overback_private.open_support_ticket(uuid,text,text,uuid),overback_private.reply_support_ticket(uuid,uuid,text,boolean),overback_private.close_support_ticket(uuid,boolean),overback_private.support_ticket_page(boolean,text,integer),overback_private.support_ticket_thread(uuid,boolean),public.overback_open_support_ticket(uuid,text,text,uuid),public.overback_reply_support_ticket(uuid,uuid,text,boolean),public.overback_close_support_ticket(uuid,boolean),public.overback_support_ticket_page(boolean,text,integer),public.overback_support_ticket_thread(uuid,boolean) from public,anon,authenticated;
grant execute on function overback_private.open_support_ticket(uuid,text,text,uuid),overback_private.reply_support_ticket(uuid,uuid,text,boolean),overback_private.close_support_ticket(uuid,boolean),overback_private.support_ticket_page(boolean,text,integer),overback_private.support_ticket_thread(uuid,boolean),public.overback_open_support_ticket(uuid,text,text,uuid),public.overback_reply_support_ticket(uuid,uuid,text,boolean),public.overback_close_support_ticket(uuid,boolean),public.overback_support_ticket_page(boolean,text,integer),public.overback_support_ticket_thread(uuid,boolean) to authenticated;
