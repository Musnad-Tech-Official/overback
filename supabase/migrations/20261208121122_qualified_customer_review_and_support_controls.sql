-- Preserve original purchase/audit; withdrawn reviews are excluded from public and staff queues.
alter table overback_private.product_reviews add column revision uuid not null default gen_random_uuid(),add column owner_edited_at timestamptz,add column withdrawn_at timestamptz;
create function overback_private.my_review_options_v2(p_user uuid,p_order uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
begin
 if auth.uid() is distinct from p_user or not overback_private.checkout_customer() then raise exception 'review_access_denied' using errcode='42501';end if;
 if not exists(select 1 from public.customer_orders o where o.id=p_order and o.customer_id=auth.uid() and o.status='delivered') then raise exception 'review_purchase_required' using errcode='42501';end if;
 return coalesce((select jsonb_agg(to_jsonb(q) order by q.product_name,q.product_id) from (
 select distinct p.id as product_id,p.name_ar as product_name,r.status,r.rating,r.id as review_id,r.body,r.revision,r.withdrawn_at is not null as withdrawn
 from public.customer_order_lines l join public.catalog_variants v on v.id=l.variant_id join public.catalog_products p on p.id=v.product_id
 left join overback_private.product_reviews r on r.product_id=p.id and r.customer_id=auth.uid()
 where l.order_id=p_order limit 30
 )q),'[]'::jsonb);
end $fn$;

create function overback_private.review_moderation_page_v2(p_status text,p_page integer)
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
begin
 if not overback_private.checkout_customer() or not overback_private.catalog_manager() then raise exception 'review_access_denied' using errcode='42501';end if;
 if p_status is null or p_status not in ('pending','approved','rejected') or p_page is null or p_page not between 0 and 1000 then raise exception 'invalid_review_page' using errcode='22023';end if;
 return coalesce((select jsonb_agg(to_jsonb(q)) from (
 select r.id,p.name_ar as product_name,r.rating,r.body,r.status,r.created_at,r.revision
 from overback_private.product_reviews r join public.catalog_products p on p.id=r.product_id where r.status=p_status and r.withdrawn_at is null order by r.created_at desc,r.id limit 21 offset p_page*20
 )q),'[]'::jsonb);
end $fn$;

create or replace function overback_private.moderate_product_review(p_review uuid,p_decision text,p_note text)
returns text language plpgsql volatile security definer set search_path='' as $fn$
declare r overback_private.product_reviews%rowtype;
begin
 if not overback_private.checkout_customer() or not overback_private.catalog_manager() then raise exception 'review_access_denied' using errcode='42501';end if;
 if p_review is null or p_decision is null or p_decision not in ('approved','rejected') or p_note is null or char_length(btrim(p_note)) not between 3 and 500 or octet_length(p_note)>2000 then raise exception 'invalid_review_decision' using errcode='22023';end if;
 select * into r from overback_private.product_reviews where id=p_review for update;
 if not found then raise exception 'review_missing' using errcode='22023';end if;
 if r.owner_edited_at is not null or r.withdrawn_at is not null then raise exception 'review_revision_required' using errcode='22023';end if;
 if r.status=p_decision then return r.status;end if;
 update overback_private.product_reviews set status=p_decision where id=p_review;
 insert into overback_private.product_review_decisions(review_id,actor_id,previous_status,new_status,note) values(p_review,auth.uid(),r.status,p_decision,btrim(p_note));
 return p_decision;
end $fn$;

create function overback_private.moderate_product_review_v2(p_review uuid,p_revision uuid,p_decision text,p_note text)
returns text language plpgsql volatile security definer set search_path='' as $fn$
declare r overback_private.product_reviews%rowtype;
begin
 if not overback_private.checkout_customer() or not overback_private.catalog_manager() then raise exception 'review_access_denied' using errcode='42501';end if;
 if p_review is null or p_decision is null or p_decision not in ('approved','rejected') or p_note is null or char_length(btrim(p_note)) not between 3 and 500 or octet_length(p_note)>2000 then raise exception 'invalid_review_decision' using errcode='22023';end if;
 select * into r from overback_private.product_reviews where id=p_review for update;
 if not found then raise exception 'review_missing' using errcode='22023';end if;
 if r.withdrawn_at is not null or r.revision is distinct from p_revision then raise exception 'review_changed' using errcode='22023';end if;
 if r.status=p_decision then return r.status;end if;
 update overback_private.product_reviews set status=p_decision where id=p_review;
 insert into overback_private.product_review_decisions(review_id,actor_id,previous_status,new_status,note) values(p_review,auth.uid(),r.status,p_decision,btrim(p_note));
 return p_decision;
end $fn$;

create function overback_private.change_own_review(p_user uuid,p_review uuid,p_expected uuid,p_operation uuid,p_action text,p_rating integer,p_body text)
returns uuid language plpgsql volatile security definer set search_path='' as $fn$
declare r overback_private.product_reviews%rowtype;b text:=btrim(p_body);
begin
 if auth.uid() is distinct from p_user or not overback_private.checkout_customer() then raise exception 'review_access_denied' using errcode='42501';end if;
 if p_review is null or p_expected is null or p_operation is null or p_expected=p_operation or p_action is null or p_action not in ('edit','withdraw') then raise exception 'invalid_review_change' using errcode='22023';end if;
 if p_action='edit' and (p_rating is null or p_rating not between 1 and 5 or b is null or char_length(b) not between 3 and 1000 or octet_length(b)>4000) then raise exception 'invalid_review' using errcode='22023';end if;
 if p_action='withdraw' and (p_rating is not null or p_body is not null) then raise exception 'invalid_review_change' using errcode='22023';end if;
 select * into r from overback_private.product_reviews where id=p_review and customer_id=p_user for update;
 if not found then raise exception 'review_access_denied' using errcode='42501';end if;
 if r.revision=p_operation then
  if (p_action='withdraw' and r.withdrawn_at is not null) or (p_action='edit' and r.withdrawn_at is null and r.rating=p_rating and r.body=b) then return r.revision;end if;
  raise exception 'review_operation_conflict' using errcode='22023';
 end if;
 if r.revision is distinct from p_expected then raise exception 'review_changed' using errcode='22023';end if;
 if p_action='withdraw' then
  update overback_private.product_reviews set status='rejected',withdrawn_at=coalesce(withdrawn_at,clock_timestamp()),revision=p_operation,owner_edited_at=clock_timestamp() where id=r.id;
 else
  update overback_private.product_reviews set rating=p_rating,body=b,status='pending',withdrawn_at=null,revision=p_operation,owner_edited_at=clock_timestamp() where id=r.id;
 end if;
 insert into overback_private.product_review_decisions(review_id,actor_id,previous_status,new_status,note) values(r.id,p_user,r.status,case when p_action='withdraw' then 'rejected' else 'pending' end,case when p_action='withdraw' then 'Customer withdrew review' else 'Customer edited review; new moderation required' end);
 return p_operation;
end $fn$;
create function public.overback_my_review_options_v2(p_user uuid,p_order uuid) returns jsonb language sql stable security invoker set search_path='' as $fn$ select overback_private.my_review_options_v2(p_user,p_order) $fn$;
create function public.overback_review_moderation_page_v2(p_status text,p_page integer) returns jsonb language sql stable security invoker set search_path='' as $fn$ select overback_private.review_moderation_page_v2(p_status,p_page) $fn$;
create function public.overback_moderate_product_review_v2(p_review uuid,p_revision uuid,p_decision text,p_note text) returns text language sql volatile security invoker set search_path='' as $fn$ select overback_private.moderate_product_review_v2(p_review,p_revision,p_decision,p_note) $fn$;
create function public.overback_change_own_review(p_user uuid,p_review uuid,p_expected uuid,p_operation uuid,p_action text,p_rating integer,p_body text) returns uuid language sql volatile security invoker set search_path='' as $fn$ select overback_private.change_own_review(p_user,p_review,p_expected,p_operation,p_action,p_rating,p_body) $fn$;
revoke all on function overback_private.my_review_options_v2(uuid,uuid),overback_private.review_moderation_page_v2(text,integer),overback_private.moderate_product_review_v2(uuid,uuid,text,text),overback_private.change_own_review(uuid,uuid,uuid,uuid,text,integer,text),public.overback_my_review_options_v2(uuid,uuid),public.overback_review_moderation_page_v2(text,integer),public.overback_moderate_product_review_v2(uuid,uuid,text,text),public.overback_change_own_review(uuid,uuid,uuid,uuid,text,integer,text) from public,anon,authenticated;
grant execute on function overback_private.my_review_options_v2(uuid,uuid),overback_private.review_moderation_page_v2(text,integer),overback_private.moderate_product_review_v2(uuid,uuid,text,text),overback_private.change_own_review(uuid,uuid,uuid,uuid,text,integer,text),public.overback_my_review_options_v2(uuid,uuid),public.overback_review_moderation_page_v2(text,integer),public.overback_moderate_product_review_v2(uuid,uuid,text,text),public.overback_change_own_review(uuid,uuid,uuid,uuid,text,integer,text) to authenticated;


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
