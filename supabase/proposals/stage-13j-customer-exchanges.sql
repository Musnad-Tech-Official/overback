-- Stage 13J: exchange via existing full-return and separate replacement purchase.
-- No new stock/financial mutations; the existing return/order contracts remain authoritative.
create table overback_private.customer_exchanges(
 return_id uuid primary key references overback_private.customer_returns(id),
 order_id uuid not null unique references public.customer_orders(id),
 customer_id uuid not null references auth.users(id),
 desired text not null check(char_length(btrim(desired)) between 3 and 500),
 created_at timestamptz not null default clock_timestamp()
);
create table overback_private.exchange_replacements(
 return_id uuid primary key references overback_private.customer_exchanges(return_id),
 replacement_order_id uuid not null unique references public.customer_orders(id),
 linked_by uuid not null references auth.users(id),
 linked_at timestamptz not null default clock_timestamp()
);
alter table overback_private.customer_exchanges enable row level security;
alter table overback_private.exchange_replacements enable row level security;
revoke all on overback_private.customer_exchanges,overback_private.exchange_replacements from public,anon,authenticated;
create trigger customer_exchanges_immutable before update or delete on overback_private.customer_exchanges for each row execute function overback_private.ledger_immutable();
create trigger exchange_replacements_immutable before update or delete on overback_private.exchange_replacements for each row execute function overback_private.ledger_immutable();

create function overback_private.exchange_request(p_actor uuid,p_order uuid,p_reason text,p_desired text)
returns uuid language plpgsql security definer set search_path='' as $fn$
declare actor uuid:=auth.uid();x overback_private.customer_exchanges%rowtype;k uuid;why text:=btrim(p_reason);desired text:=btrim(p_desired);
begin
 if actor is distinct from p_actor or not overback_private.checkout_customer() then raise exception 'exchange_access_denied' using errcode='42501';end if;
 if p_order is null or why is null or char_length(why) not between 3 and 500 or desired is null or char_length(desired) not between 3 and 500 then raise exception 'invalid_exchange' using errcode='22023';end if;
 perform overback_private.require_commercial_accounting();
 perform 1 from public.customer_orders where id=p_order and customer_id=actor and status='delivered' for update;
 if not found then raise exception 'exchange_access_denied' using errcode='42501';end if;
 select * into x from overback_private.customer_exchanges where order_id=p_order;
 if found then
  if x.desired=desired and exists(select 1 from overback_private.customer_returns r where r.id=x.return_id and r.reason=why) then return x.return_id;end if;
  raise exception 'exchange_conflict' using errcode='22023';
 end if;
 if exists(select 1 from overback_private.customer_returns where order_id=p_order) then raise exception 'exchange_return_exists' using errcode='22023';end if;
 k:=overback_private.request_customer_return(gen_random_uuid(),p_order,why);
 insert into overback_private.customer_exchanges(return_id,order_id,customer_id,desired) values(k,p_order,actor,desired);
 return k;
end $fn$;

create function overback_private.exchange_rows(p_actor uuid,p_order uuid,p_page integer,p_staff boolean)
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
begin
 if p_actor is distinct from auth.uid() or not overback_private.checkout_customer() then raise exception 'exchange_access_denied' using errcode='42501';end if;
 if p_staff is null or p_page is null or p_page not between 0 and 10000 or (not p_staff and (p_order is null or p_page<>0)) then raise exception 'invalid_exchange_query' using errcode='22023';end if;
 if p_staff and not overback_private.order_manager() then raise exception 'exchange_access_denied' using errcode='42501';end if;
 return coalesce((select jsonb_agg(to_jsonb(q) order by q.created_at desc,q.return_id) from (
  select x.return_id,x.order_id,x.desired,x.created_at,replacement.replacement_order_id,
   case when replacement.return_id is not null then 'completed' when f.return_id is not null then 'awaiting_replacement'
   when i.return_id is not null then 'received' when w.approved is false then 'rejected' when w.approved is true then 'approved' else 'requested' end status
  from overback_private.customer_exchanges x
  left join overback_private.return_reviews w on w.return_id=x.return_id
  left join overback_private.return_inspections i on i.return_id=x.return_id
  left join overback_private.return_refunds f on f.return_id=x.return_id
  left join overback_private.exchange_replacements replacement on replacement.return_id=x.return_id
  where (p_staff or x.customer_id=auth.uid()) and (p_order is null or x.order_id=p_order)
  order by x.created_at desc,x.return_id limit 21 offset p_page*20
 )q),'[]'::jsonb);
end $fn$;

create function overback_private.exchange_link(p_return uuid,p_replacement uuid)
returns boolean language plpgsql security definer set search_path='' as $fn$
declare x overback_private.customer_exchanges%rowtype;prior uuid;o public.customer_orders%rowtype;
begin
 if not overback_private.order_manager() then raise exception 'exchange_access_denied' using errcode='42501';end if;
 if p_return is null or p_replacement is null then raise exception 'invalid_exchange' using errcode='22023';end if;
 select * into x from overback_private.customer_exchanges where return_id=p_return for update;
 if not found then raise exception 'exchange_unavailable' using errcode='22023';end if;
 select replacement_order_id into prior from overback_private.exchange_replacements where return_id=p_return;
 if prior is not null then
  if prior=p_replacement then return true;end if;
  raise exception 'exchange_conflict' using errcode='22023';
 end if;
 if not exists(select 1 from overback_private.return_refunds where return_id=p_return) then raise exception 'exchange_refund_required' using errcode='22023';end if;
 select * into o from public.customer_orders where id=p_replacement for update;
 if not found or o.id=x.order_id or o.customer_id is distinct from x.customer_id or o.status<>'delivered' or o.created_at<x.created_at
  or not exists(select 1 from overback_private.ledger_journals j where j.source_id=o.id and j.source_type='order_delivery' and j.reversal_of is null)
  or exists(select 1 from overback_private.customer_returns r where r.order_id=o.id)
 then raise exception 'exchange_replacement_ineligible' using errcode='22023';end if;
 insert into overback_private.exchange_replacements(return_id,replacement_order_id,linked_by) values(p_return,p_replacement,auth.uid());
 return true;
end $fn$;

revoke all on function overback_private.exchange_request(uuid,uuid,text,text),overback_private.exchange_rows(uuid,uuid,integer,boolean),overback_private.exchange_link(uuid,uuid) from public,anon,authenticated;
grant execute on function overback_private.exchange_request(uuid,uuid,text,text),overback_private.exchange_rows(uuid,uuid,integer,boolean),overback_private.exchange_link(uuid,uuid) to authenticated;
create function public.overback_request_exchange(p_actor uuid,p_order uuid,p_reason text,p_desired text)
returns uuid language sql security invoker set search_path='' as $fn$ select overback_private.exchange_request(p_actor,p_order,p_reason,p_desired) $fn$;
create function public.overback_exchange_rows(p_actor uuid,p_order uuid,p_page integer,p_staff boolean)
returns jsonb language sql stable security invoker set search_path='' as $fn$ select overback_private.exchange_rows(p_actor,p_order,p_page,p_staff) $fn$;
create function public.overback_link_exchange(p_return uuid,p_replacement uuid)
returns boolean language sql security invoker set search_path='' as $fn$ select overback_private.exchange_link(p_return,p_replacement) $fn$;
revoke all on function public.overback_request_exchange(uuid,uuid,text,text),public.overback_exchange_rows(uuid,uuid,integer,boolean),public.overback_link_exchange(uuid,uuid) from public,anon,authenticated;
grant execute on function public.overback_request_exchange(uuid,uuid,text,text),public.overback_exchange_rows(uuid,uuid,integer,boolean),public.overback_link_exchange(uuid,uuid) to authenticated;
