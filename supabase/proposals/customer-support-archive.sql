-- Customer archive only affects a closed ticket's visibility; staff history and direct links remain intact.
alter table overback_private.support_tickets add column customer_archived_at timestamptz;
create or replace function overback_private.support_ticket_page(p_staff boolean,p_state text,p_page integer)
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
declare out_rows jsonb;
begin
 if not overback_private.checkout_customer() or p_staff is null or (p_staff and not overback_private.support_staff()) then raise exception 'support_access_denied' using errcode='42501';end if;
 if p_page is null or p_page not between 0 and 10000 or (p_state is not null and p_state not in('open','closed')) then raise exception 'invalid_support_page' using errcode='22023';end if;
 select coalesce(jsonb_agg(to_jsonb(q) order by q.updated_at desc,q.id desc),'[]'::jsonb) into out_rows from (
 select t.id,t.order_id,t.subject,t.state,t.created_at,t.updated_at from overback_private.support_tickets t
 where (p_staff or (t.customer_id=auth.uid() and t.customer_archived_at is null)) and (p_state is null or t.state=p_state)
 order by t.updated_at desc,t.id desc limit 21 offset p_page*20)q;
 return out_rows;
end $fn$;

create function overback_private.own_archived_support_page(p_user uuid,p_page integer) returns jsonb language plpgsql stable security definer set search_path='' as $fn$
begin
 if auth.uid() is distinct from p_user or not overback_private.checkout_customer() then raise exception 'support_access_denied' using errcode='42501';end if;
 if p_page is null or p_page not between 0 and 10000 then raise exception 'invalid_support_page' using errcode='22023';end if;
 return coalesce((select jsonb_agg(to_jsonb(q) order by q.updated_at desc,q.id desc) from (select t.id,t.order_id,t.subject,t.state,t.created_at,t.updated_at from overback_private.support_tickets t where t.customer_id=p_user and t.state='closed' and t.customer_archived_at is not null order by t.updated_at desc,t.id desc limit 21 offset p_page*20)q),'[]'::jsonb);
end $fn$;
create function overback_private.archive_own_support_ticket(p_user uuid,p_ticket uuid,p_archive boolean) returns boolean language plpgsql volatile security definer set search_path='' as $fn$
declare t overback_private.support_tickets%rowtype;
begin
 if auth.uid() is distinct from p_user or not overback_private.checkout_customer() then raise exception 'support_access_denied' using errcode='42501';end if;
 if p_archive is null then raise exception 'invalid_archive_state' using errcode='22023';end if;
 select * into t from overback_private.support_tickets where id=p_ticket and customer_id=p_user for update;
 if not found then raise exception 'support_access_denied' using errcode='42501';end if;
 if t.state<>'closed' then raise exception 'support_ticket_open' using errcode='22023';end if;
 update overback_private.support_tickets set customer_archived_at=case when p_archive then coalesce(customer_archived_at,clock_timestamp()) else null end where id=t.id;
 return p_archive;
end $fn$;
create function public.overback_own_archived_support_page(p_user uuid,p_page integer) returns jsonb language sql stable security invoker set search_path='' as $fn$ select overback_private.own_archived_support_page(p_user,p_page) $fn$;
create function public.overback_archive_own_support_ticket(p_user uuid,p_ticket uuid,p_archive boolean) returns boolean language sql volatile security invoker set search_path='' as $fn$ select overback_private.archive_own_support_ticket(p_user,p_ticket,p_archive) $fn$;
revoke all on function overback_private.own_archived_support_page(uuid,integer),overback_private.archive_own_support_ticket(uuid,uuid,boolean),public.overback_own_archived_support_page(uuid,integer),public.overback_archive_own_support_ticket(uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function overback_private.own_archived_support_page(uuid,integer),overback_private.archive_own_support_ticket(uuid,uuid,boolean),public.overback_own_archived_support_page(uuid,integer),public.overback_archive_own_support_ticket(uuid,uuid,boolean) to authenticated;
