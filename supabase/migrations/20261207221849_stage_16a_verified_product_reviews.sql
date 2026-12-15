-- Candidate: one verified purchase review per customer/product. No public identity projection.
create table overback_private.product_reviews(
 id uuid primary key default gen_random_uuid(),
 product_id uuid not null references public.catalog_products(id) on delete restrict,
 customer_id uuid not null references auth.users(id) on delete restrict,
 order_id uuid not null references public.customer_orders(id) on delete restrict,
 rating integer not null check(rating between 1 and 5),
 body text not null check(char_length(body) between 3 and 1000),
 status text not null default 'pending' check(status in ('pending','approved','rejected')),
 created_at timestamptz not null default clock_timestamp(),
 unique(customer_id,product_id)
);
create index product_reviews_public_idx on overback_private.product_reviews(product_id,created_at desc,id) where status='approved';
create index product_reviews_moderation_idx on overback_private.product_reviews(status,created_at desc,id);
create index product_reviews_order_idx on overback_private.product_reviews(order_id);
create table overback_private.product_review_decisions(
 id bigint generated always as identity primary key,
 review_id uuid not null references overback_private.product_reviews(id) on delete restrict,
 actor_id uuid not null references auth.users(id) on delete restrict,
 previous_status text not null,new_status text not null,note text not null check(char_length(note) between 3 and 500),
 created_at timestamptz not null default clock_timestamp()
);
create index product_review_decisions_review_idx on overback_private.product_review_decisions(review_id);
alter table overback_private.product_reviews enable row level security;
alter table overback_private.product_review_decisions enable row level security;
revoke all on overback_private.product_reviews,overback_private.product_review_decisions from public,anon,authenticated;
revoke all on sequence overback_private.product_review_decisions_id_seq from public,anon,authenticated;
create function overback_private.submit_product_review(p_order uuid,p_product uuid,p_rating integer,p_body text)
returns uuid language plpgsql volatile security definer set search_path='' as $fn$
declare r overback_private.product_reviews%rowtype; result uuid; actor uuid:=auth.uid();
begin
 if not overback_private.checkout_customer() then raise exception 'review_access_denied' using errcode='42501';end if;
 if p_order is null or p_product is null or p_rating is null or p_rating not between 1 and 5 or p_body is null or char_length(btrim(p_body)) not between 3 and 1000 or octet_length(p_body)>4000 then raise exception 'invalid_review' using errcode='22023';end if;
 if not exists(select 1 from public.customer_orders o join public.customer_order_lines l on l.order_id=o.id join public.catalog_variants v on v.id=l.variant_id where o.id=p_order and o.customer_id=actor and o.status='delivered' and v.product_id=p_product) then raise exception 'review_purchase_required' using errcode='42501';end if;
 insert into overback_private.product_reviews(product_id,customer_id,order_id,rating,body) values(p_product,actor,p_order,p_rating,btrim(p_body)) on conflict(customer_id,product_id) do nothing returning id into result;
 if result is not null then return result;end if;
 select * into strict r from overback_private.product_reviews where customer_id=actor and product_id=p_product;
 if r.order_id is distinct from p_order or r.rating is distinct from p_rating or r.body is distinct from btrim(p_body) then raise exception 'review_already_exists' using errcode='22023';end if;
 return r.id;
end $fn$;
create function public.overback_submit_product_review(p_order uuid,p_product uuid,p_rating integer,p_body text)
returns uuid language sql volatile security invoker set search_path='' as $fn$ select overback_private.submit_product_review(p_order,p_product,p_rating,p_body) $fn$;
create function overback_private.product_review_page(p_product uuid,p_page integer)
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
begin
 if p_product is null or p_page is null or p_page not between 0 and 1000 then raise exception 'invalid_review_page' using errcode='22023';end if;
 return coalesce((select jsonb_agg(to_jsonb(q)) from (
 select r.rating,r.body,(r.created_at at time zone 'Asia/Aden')::date::text as date
 from overback_private.product_reviews r join public.catalog_products p on p.id=r.product_id join public.catalog_categories c on c.id=p.category_id
 where r.product_id=p_product and r.status='approved' and p.active and c.active
 order by r.created_at desc,r.id limit 21 offset p_page*20
 )q),'[]'::jsonb);
end $fn$;
create function public.overback_product_review_page(p_product uuid,p_page integer)
returns jsonb language sql stable security invoker set search_path='' as $fn$ select overback_private.product_review_page(p_product,p_page) $fn$;
create function overback_private.review_moderation_page(p_status text,p_page integer)
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
begin
 if not overback_private.checkout_customer() or not overback_private.catalog_manager() then raise exception 'review_access_denied' using errcode='42501';end if;
 if p_status is null or p_status not in ('pending','approved','rejected') or p_page is null or p_page not between 0 and 1000 then raise exception 'invalid_review_page' using errcode='22023';end if;
 return coalesce((select jsonb_agg(to_jsonb(q)) from (
 select r.id,p.name_ar as product_name,r.rating,r.body,r.status,r.created_at
 from overback_private.product_reviews r join public.catalog_products p on p.id=r.product_id where r.status=p_status order by r.created_at desc,r.id limit 21 offset p_page*20
 )q),'[]'::jsonb);
end $fn$;
create function public.overback_review_moderation_page(p_status text,p_page integer)
returns jsonb language sql stable security invoker set search_path='' as $fn$ select overback_private.review_moderation_page(p_status,p_page) $fn$;
create function overback_private.moderate_product_review(p_review uuid,p_decision text,p_note text)
returns text language plpgsql volatile security definer set search_path='' as $fn$
declare r overback_private.product_reviews%rowtype;
begin
 if not overback_private.checkout_customer() or not overback_private.catalog_manager() then raise exception 'review_access_denied' using errcode='42501';end if;
 if p_review is null or p_decision is null or p_decision not in ('approved','rejected') or p_note is null or char_length(btrim(p_note)) not between 3 and 500 or octet_length(p_note)>2000 then raise exception 'invalid_review_decision' using errcode='22023';end if;
 select * into r from overback_private.product_reviews where id=p_review for update;
 if not found then raise exception 'review_missing' using errcode='22023';end if;
 if r.status=p_decision then return r.status;end if;
 update overback_private.product_reviews set status=p_decision where id=p_review;
 insert into overback_private.product_review_decisions(review_id,actor_id,previous_status,new_status,note) values(p_review,auth.uid(),r.status,p_decision,btrim(p_note));
 return p_decision;
end $fn$;
create function public.overback_moderate_product_review(p_review uuid,p_decision text,p_note text)
returns text language sql volatile security invoker set search_path='' as $fn$ select overback_private.moderate_product_review(p_review,p_decision,p_note) $fn$;
revoke all on function overback_private.submit_product_review(uuid,uuid,integer,text),public.overback_submit_product_review(uuid,uuid,integer,text) from public,anon,authenticated;
grant execute on function overback_private.submit_product_review(uuid,uuid,integer,text),public.overback_submit_product_review(uuid,uuid,integer,text) to authenticated;
revoke all on function overback_private.product_review_page(uuid,integer),public.overback_product_review_page(uuid,integer) from public,anon,authenticated;
grant execute on function overback_private.product_review_page(uuid,integer),public.overback_product_review_page(uuid,integer) to anon,authenticated;
revoke all on function overback_private.review_moderation_page(text,integer),public.overback_review_moderation_page(text,integer) from public,anon,authenticated;
grant execute on function overback_private.review_moderation_page(text,integer),public.overback_review_moderation_page(text,integer) to authenticated;
revoke all on function overback_private.moderate_product_review(uuid,text,text),public.overback_moderate_product_review(uuid,text,text) from public,anon,authenticated;
grant execute on function overback_private.moderate_product_review(uuid,text,text),public.overback_moderate_product_review(uuid,text,text) to authenticated;

-- Customer-owned options: never accept a client-provided purchase assertion.
create function overback_private.my_review_options(p_order uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
begin
 if not overback_private.checkout_customer() then raise exception 'review_access_denied' using errcode='42501';end if;
 if not exists(select 1 from public.customer_orders o where o.id=p_order and o.customer_id=auth.uid() and o.status='delivered') then raise exception 'review_purchase_required' using errcode='42501';end if;
 return coalesce((select jsonb_agg(to_jsonb(q) order by q.product_name,q.product_id) from (
 select distinct p.id as product_id,p.name_ar as product_name,r.status,r.rating
 from public.customer_order_lines l join public.catalog_variants v on v.id=l.variant_id join public.catalog_products p on p.id=v.product_id
 left join overback_private.product_reviews r on r.product_id=p.id and r.customer_id=auth.uid()
 where l.order_id=p_order limit 30
 )q),'[]'::jsonb);
end $fn$;
create function public.overback_my_review_options(p_order uuid)
returns jsonb language sql stable security invoker set search_path='' as $fn$ select overback_private.my_review_options(p_order) $fn$;
revoke all on function overback_private.my_review_options(uuid),public.overback_my_review_options(uuid) from public,anon,authenticated;
grant execute on function overback_private.my_review_options(uuid),public.overback_my_review_options(uuid) to authenticated;

create function overback_private.product_review_summary(p_product uuid)
returns jsonb language sql stable security definer set search_path='' as $fn$
 select jsonb_build_object('count',count(*)::text,'average',round(avg(r.rating),1)::text)
 from overback_private.product_reviews r join public.catalog_products p on p.id=r.product_id join public.catalog_categories c on c.id=p.category_id
 where r.product_id=p_product and r.status='approved' and p.active and c.active
$fn$;
create function public.overback_product_review_summary(p_product uuid)
returns jsonb language sql stable security invoker set search_path='' as $fn$ select overback_private.product_review_summary(p_product) $fn$;
revoke all on function overback_private.product_review_summary(uuid),public.overback_product_review_summary(uuid) from public,anon,authenticated;
grant execute on function overback_private.product_review_summary(uuid),public.overback_product_review_summary(uuid) to anon,authenticated;
