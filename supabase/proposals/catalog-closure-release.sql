-- Candidate only: qualify in isolated SQL QA before applying to hosted Supabase.
-- Return product IDs, never individual sales, customers, amounts or exact sales counts.
create function overback_private.home_bestsellers(p_region uuid)
returns jsonb language sql stable security definer set search_path='' as $fn$
 select coalesce(jsonb_agg(s.product_id order by s.units desc,s.product_id),'[]'::jsonb)
 from (
  select v.product_id,sum(l.quantity)::bigint as units
  from public.customer_orders o
  join overback_private.delivery_outcomes d on d.order_id=o.id and d.outcome='delivered'
  join public.customer_order_lines l on l.order_id=o.id
  join public.catalog_variants v on v.id=l.variant_id and v.active
  join public.catalog_products p on p.id=v.product_id and p.active
  join public.catalog_categories c on c.id=p.category_id and c.active
  join public.pricing_regions r on r.id=o.region_id and r.active
  where o.region_id=p_region and o.status='delivered'
   and d.created_at>=statement_timestamp()-interval '30 days'
   and not exists(select 1 from overback_private.customer_returns rr where rr.order_id=o.id)
   and exists(select 1 from public.catalog_prices pr where pr.variant_id=v.id and pr.region_id=p_region and pr.active)
  group by v.product_id having count(distinct o.customer_id)>=3
  order by units desc,v.product_id limit 12
 ) s
$fn$;
create function public.overback_home_bestsellers(p_region uuid)
returns jsonb language sql stable security invoker set search_path='' as $fn$
 select overback_private.home_bestsellers(p_region)
$fn$;
revoke all on function overback_private.home_bestsellers(uuid),public.overback_home_bestsellers(uuid) from public,anon,authenticated;
grant execute on function overback_private.home_bestsellers(uuid),public.overback_home_bestsellers(uuid) to anon,authenticated;

-- Only observe real active base-price changes after installation. No synthetic comparison prices.
create table overback_private.catalog_price_observations(
 variant_id uuid not null,region_id uuid not null,
 observed_price numeric(14,0) not null check(observed_price>0),
 observed_active boolean not null,
 observed_since timestamptz not null,
 previous_price numeric(14,0),
 reduced_at timestamptz,
 primary key(variant_id,region_id),
 foreign key(variant_id,region_id) references public.catalog_prices(variant_id,region_id) on delete cascade,
 check((previous_price is null)=(reduced_at is null)),
 check(previous_price is null or previous_price>observed_price)
);
alter table overback_private.catalog_price_observations enable row level security;
revoke all on overback_private.catalog_price_observations from public,anon,authenticated;
insert into overback_private.catalog_price_observations(variant_id,region_id,observed_price,observed_active,observed_since)
select variant_id,region_id,price_yer,active,statement_timestamp() from public.catalog_prices;
create function overback_private.observe_catalog_price()
returns trigger language plpgsql security definer set search_path='' as $fn$
declare prior overback_private.catalog_price_observations%rowtype;now_at timestamptz:=statement_timestamp();previous numeric;reduced timestamptz;
begin
 select * into prior from overback_private.catalog_price_observations where variant_id=new.variant_id and region_id=new.region_id for update;
 if found and prior.observed_price=new.price_yer and prior.observed_active=new.active then return new;end if;
 if tg_op='UPDATE' and found and old.variant_id=new.variant_id and old.region_id=new.region_id
   and old.active and new.active and prior.observed_active and prior.observed_price=old.price_yer
   and old.price_yer>new.price_yer and prior.observed_since<=now_at-interval '24 hours' then
  previous:=old.price_yer;reduced:=now_at;
 end if;
 insert into overback_private.catalog_price_observations(variant_id,region_id,observed_price,observed_active,observed_since,previous_price,reduced_at)
 values(new.variant_id,new.region_id,new.price_yer,new.active,now_at,previous,reduced)
 on conflict(variant_id,region_id) do update set observed_price=excluded.observed_price,observed_active=excluded.observed_active,observed_since=excluded.observed_since,previous_price=excluded.previous_price,reduced_at=excluded.reduced_at;
 return new;
end $fn$;
revoke all on function overback_private.observe_catalog_price() from public,anon,authenticated;
create trigger observe_catalog_price after insert or update of price_yer,active on public.catalog_prices
for each row execute function overback_private.observe_catalog_price();
-- YER only: never compare FX-converted prices as if an exchange-rate change were a product discount.
create function overback_private.home_price_reductions(p_region uuid)
returns jsonb language sql stable security definer set search_path='' as $fn$
 select coalesce(jsonb_agg(jsonb_build_object('variant_id',s.variant_id,'previous_yer',s.previous_price::text,'current_yer',s.observed_price::text) order by s.reduced_at desc,s.variant_id),'[]'::jsonb)
 from (
  select h.variant_id,h.previous_price,h.observed_price,h.reduced_at
  from overback_private.catalog_price_observations h
  join public.catalog_prices pr on pr.variant_id=h.variant_id and pr.region_id=h.region_id and pr.active and pr.price_yer=h.observed_price
  join public.catalog_variants v on v.id=h.variant_id and v.active
  join public.catalog_products p on p.id=v.product_id and p.active
  join public.catalog_categories c on c.id=p.category_id and c.active
  join public.pricing_regions r on r.id=h.region_id and r.active
  where h.region_id=p_region and h.observed_active and h.previous_price>h.observed_price
   and h.reduced_at>=statement_timestamp()-interval '30 days'
  order by h.reduced_at desc,h.variant_id limit 24
 ) s
$fn$;
create function public.overback_home_price_reductions(p_region uuid)
returns jsonb language sql stable security invoker set search_path='' as $fn$
 select overback_private.home_price_reductions(p_region)
$fn$;
revoke all on function overback_private.home_price_reductions(uuid),public.overback_home_price_reductions(uuid) from public,anon,authenticated;
grant execute on function overback_private.home_price_reductions(uuid),public.overback_home_price_reductions(uuid) to anon,authenticated;


-- Qualification candidate. Return public product facts, not buyer, order or staff data.
create function overback_private.product_public_information(p_product uuid)
returns jsonb language sql stable security definer set search_path='' as $fn$
 select jsonb_build_object(
  'return_policy',case when rp.id is null then null else jsonb_build_object('allowed',rp.allowed,'days',rp.days,'refund_delivery',rp.refund_delivery) end,
  'ratings',(select coalesce(jsonb_agg(jsonb_build_object('rating',n,'count',(select count(*)::text from overback_private.product_reviews r where r.product_id=p.id and r.status='approved' and r.rating=n)) order by n desc),'[]'::jsonb) from generate_series(1,5) n)
 )
 from public.catalog_products p join public.catalog_categories c on c.id=p.category_id and c.active
 left join lateral (select id,allowed,days,refund_delivery from overback_private.return_policies where product_id=p.id or category_id=p.category_id order by (product_id is not null) desc limit 1) rp on true
 where p.id=p_product and p.active
$fn$;
create function public.overback_product_public_information(p_product uuid)
returns jsonb language sql stable security invoker set search_path='' as $fn$
 select overback_private.product_public_information(p_product)
$fn$;
revoke all on function overback_private.product_public_information(uuid),public.overback_product_public_information(uuid) from public,anon,authenticated;
grant execute on function overback_private.product_public_information(uuid),public.overback_product_public_information(uuid) to anon,authenticated;


-- Candidate: install only after isolated qualification. No inventory mutations.
alter table public.catalog_variants
 add column image_url text check(image_url is null or (char_length(image_url)<=2048 and image_url ~ '^https://[^[:space:]]+$')),
 add column color_hex text check(color_hex is null or color_hex ~ '^#[0-9A-Fa-f]{6}$');
grant insert(image_url,color_hex),update(image_url,color_hex) on public.catalog_variants to authenticated;
-- Publicly expose the allowed cart quantity (capped at 99), never warehouse totals or reservations.
create function overback_private.product_variant_presentation(p_product uuid,p_region uuid,p_currency text)
returns jsonb language sql stable security definer set search_path='' as $fn$
 select coalesce(jsonb_agg(jsonb_build_object('id',v.id,'image_url',v.image_url,'color_hex',v.color_hex,'max_quantity',least(99,coalesce(q.available,0))) order by v.id),'[]'::jsonb)
 from public.catalog_offers o join public.catalog_variants v on v.id=o.variant_id
 left join lateral (
  select sum(greatest(l.quantity-overback_private.held_quantity(l.id),0)) available
  from public.inventory_lots l where l.variant_id=v.id and (l.expires_on is null or l.expires_on >= (statement_timestamp() at time zone 'Asia/Aden')::date)
 ) q on true
 where o.product_id=p_product and o.region_id=p_region and o.currency_code=p_currency
$fn$;
create function public.overback_product_variant_presentation(p_product uuid,p_region uuid,p_currency text)
returns jsonb language sql stable security invoker set search_path='' as $fn$
 select overback_private.product_variant_presentation(p_product,p_region,p_currency)
$fn$;
revoke all on function overback_private.product_variant_presentation(uuid,uuid,text),public.overback_product_variant_presentation(uuid,uuid,text) from public,anon,authenticated;
grant execute on function overback_private.product_variant_presentation(uuid,uuid,text),public.overback_product_variant_presentation(uuid,uuid,text) to anon,authenticated;


-- Candidate: extend existing managed home slots, preserve existing category rows and authorization.
alter table public.home_product_sections
 alter column category_id drop not null,
 add column source_kind text not null default 'category' check(source_kind in ('category','manual','new','bestsellers','discounts')),
 add column layout text not null default 'grid' check(layout in ('grid','rail')),
 add column item_limit integer not null default 6 check(item_limit between 1 and 6),
 add column subtitle text check(char_length(subtitle)<=140),
 add column product_ids uuid[] not null default '{}' check(cardinality(product_ids)<=12),
 add constraint home_section_source_shape check((source_kind='category')=(category_id is not null) and ((source_kind='manual' and cardinality(product_ids)>0) or (source_kind<>'manual' and cardinality(product_ids)=0)));
drop policy visible_home_product_sections on public.home_product_sections;
create policy visible_home_product_sections on public.home_product_sections for select to anon,authenticated using(
 active and (starts_at is null or starts_at<=statement_timestamp()) and (ends_at is null or ends_at>statement_timestamp())
 and (source_kind<>'category' or exists(select 1 from public.catalog_categories c where c.id=category_id and c.active))
 and (region_id is null or exists(select 1 from public.pricing_regions r where r.id=region_id and r.active))
);
create or replace function overback_private.manage_home_product_sections(p_actor uuid,p_action text,p_slot integer,p_expected uuid,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare a uuid:=auth.uid();prior public.home_product_sections%rowtype;title_value text;category_value uuid;region_value uuid;from_value timestamptz;to_value timestamptz;stock_value boolean;active_value boolean;source_value text;layout_value text;limit_value integer;subtitle_value text;ids_value uuid[];
begin
 if a is distinct from p_actor or not overback_private.checkout_customer() or not exists(select 1 from public.staff_memberships where user_id=a and active and role in ('owner','admin')) then raise exception 'home_sections_access_denied' using errcode='42501';end if;
 if p_action is null or p_action not in ('list','save','remove') then raise exception 'invalid_home_section_action' using errcode='22023';end if;
 if p_action<>'list' then
  if p_slot is null or p_slot not between 1 and 8 then raise exception 'invalid_home_section_slot' using errcode='22023';end if;
  perform pg_advisory_xact_lock(hashtextextended('overback_home_section:'||p_slot::text,0));
  select * into prior from public.home_product_sections where slot=p_slot for update;
  if prior.revision is distinct from p_expected then raise exception 'home_section_stale' using errcode='22023';end if;
  if p_action='remove' then
   if prior.active then raise exception 'disable_home_section_first' using errcode='22023';end if;
   delete from public.home_product_sections where slot=p_slot;
  else
   if jsonb_typeof(p_data) is distinct from 'object' or not(p_data ?& array['title','category_id','region_id','in_stock_only','active','starts_at','ends_at']) or (p_data-array['title','category_id','region_id','in_stock_only','active','starts_at','ends_at','source_kind','layout','item_limit','subtitle','product_ids'])<>'{}'::jsonb or jsonb_typeof(p_data->'title') is distinct from 'string' or jsonb_typeof(p_data->'active') is distinct from 'boolean' or jsonb_typeof(p_data->'in_stock_only') is distinct from 'boolean' then raise exception 'invalid_home_section_data' using errcode='22023';end if;
   if not(p_data ? 'source_kind') and prior.source_kind is not null and prior.source_kind<>'category' then raise exception 'home_section_upgrade_required' using errcode='22023';end if;
   source_value:=coalesce(p_data->>'source_kind','category');layout_value:=coalesce(p_data->>'layout','grid');limit_value:=coalesce((p_data->>'item_limit')::integer,6);subtitle_value:=nullif(btrim(p_data->>'subtitle'),'');
   if p_data ? 'product_ids' and jsonb_typeof(p_data->'product_ids') is distinct from 'array' then raise exception 'invalid_home_section_products' using errcode='22023';end if;
   if jsonb_array_length(coalesce(p_data->'product_ids','[]'::jsonb))>12 then raise exception 'invalid_home_section_products' using errcode='22023';end if;
   ids_value:=array(select value::uuid from jsonb_array_elements_text(coalesce(p_data->'product_ids','[]'::jsonb)) with ordinality as t(value,ord) order by ord);
   if source_value not in ('category','manual','new','bestsellers','discounts') or layout_value not in ('grid','rail') or limit_value not between 1 and 6 or char_length(subtitle_value)>140 or array_position(ids_value,null) is not null or cardinality(ids_value)<>(select count(distinct id) from unnest(ids_value) as t(id)) or (source_value='manual' and cardinality(ids_value)<1) or (source_value<>'manual' and cardinality(ids_value)<>0) then raise exception 'invalid_home_section_source' using errcode='22023';end if;
   title_value:=btrim(p_data->>'title');category_value:=(p_data->>'category_id')::uuid;region_value:=(p_data->>'region_id')::uuid;
   from_value:=(p_data->>'starts_at')::timestamptz;to_value:=(p_data->>'ends_at')::timestamptz;stock_value:=(p_data->>'in_stock_only')::boolean;active_value:=(p_data->>'active')::boolean;
   if char_length(title_value) not between 1 and 100 or (source_value='category' and (category_value is null or not exists(select 1 from public.catalog_categories where id=category_value and (not active_value or active)))) or (source_value<>'category' and category_value is not null) or (source_value='manual' and exists(select 1 from unnest(ids_value) as t(id) where not exists(select 1 from public.catalog_products p where p.id=t.id and (not active_value or p.active)))) or (region_value is not null and not exists(select 1 from public.pricing_regions where id=region_value and (not active_value or active))) or (from_value is not null and to_value is not null and from_value>=to_value) then raise exception 'invalid_home_section_data' using errcode='22023';end if;
   insert into public.home_product_sections(slot,title,category_id,region_id,in_stock_only,active,starts_at,ends_at,source_kind,layout,item_limit,subtitle,product_ids) values(p_slot,title_value,category_value,region_value,stock_value,active_value,from_value,to_value,source_value,layout_value,limit_value,subtitle_value,ids_value)
   on conflict(slot) do update set title=excluded.title,category_id=excluded.category_id,region_id=excluded.region_id,in_stock_only=excluded.in_stock_only,active=excluded.active,starts_at=excluded.starts_at,ends_at=excluded.ends_at,source_kind=excluded.source_kind,layout=excluded.layout,item_limit=excluded.item_limit,subtitle=excluded.subtitle,product_ids=excluded.product_ids,revision=gen_random_uuid();
  end if;
 end if;
 return coalesce((select jsonb_agg(to_jsonb(section) order by section.slot) from public.home_product_sections section),'[]'::jsonb);
end $fn$;


-- Candidate: qualify after home-product-sections-v2. No hosted data changes.
alter table public.catalog_products add column archived_at timestamptz,
 add constraint catalog_product_archived_inactive check(archived_at is null or not active);
create index catalog_product_archive_list on public.catalog_products(archived_at,id);
-- No ordinary client UPDATE/INSERT grant for archived_at; only the guarded RPC.
create function overback_private.product_lifecycle(p_id uuid,p_action text,p_expected_active boolean,p_expected_archive timestamptz)
returns text language plpgsql volatile security definer set search_path='' as $fn$
declare p public.catalog_products%rowtype;
begin
 if not overback_private.catalog_manager() then raise exception 'catalog_access_denied' using errcode='42501';end if;
 if p_id is null or p_expected_active is null or p_action is null or p_action not in ('publish','unpublish','archive','restore','delete') then raise exception 'invalid_product_action' using errcode='22023';end if;
 select * into p from public.catalog_products where id=p_id for update;
 if not found then raise exception 'product_missing' using errcode='22023';end if;
 if p.active is distinct from p_expected_active or p.archived_at is distinct from p_expected_archive then raise exception 'product_changed' using errcode='40001';end if;
 case p_action
 when 'publish' then
  if p.archived_at is not null then raise exception 'product_archived' using errcode='22023';end if;
  if not exists(select 1 from public.catalog_categories c where c.id=p.category_id and c.active)
   or not exists(select 1 from public.catalog_variants v join public.catalog_prices pr on pr.variant_id=v.id join public.pricing_regions r on r.id=pr.region_id where v.product_id=p.id and v.active and pr.active and r.active)
  then raise exception 'product_not_ready' using errcode='22023';end if;
  update public.catalog_products set active=true where id=p.id;
  return 'published';
 when 'unpublish' then
  if p.archived_at is not null then raise exception 'product_archived' using errcode='22023';end if;
  update public.catalog_products set active=false where id=p.id;
  return 'unpublished';
 when 'archive' then
  if p.archived_at is not null then raise exception 'product_archived' using errcode='22023';end if;
  update public.catalog_products set active=false,archived_at=clock_timestamp() where id=p.id;
  return 'archived';
 when 'restore' then
  if p.archived_at is null then raise exception 'product_changed' using errcode='40001';end if;
  update public.catalog_products set active=false,archived_at=null where id=p.id;
  return 'restored';
 when 'delete' then
  -- Physical deletion is intentionally limited to empty, unpublished drafts.
  -- Do not cascade over sellable options, inventory, orders, reviews or policies.
  if p.active or p.archived_at is not null or exists(select 1 from public.catalog_variants v where v.product_id=p.id)
   or exists(select 1 from public.home_product_sections h where p.id=any(h.product_ids))
   or exists(select 1 from public.home_banners h where h.product_id=p.id)
   or exists(select 1 from overback_private.product_reviews r where r.product_id=p.id)
   or exists(select 1 from overback_private.return_policies r where r.product_id=p.id)
  then raise exception 'product_has_dependencies' using errcode='22023';end if;
  begin
   delete from public.catalog_products where id=p.id;
  exception when foreign_key_violation then raise exception 'product_has_dependencies' using errcode='22023';end;
  return 'deleted';
 end case;
end $fn$;
create function public.overback_product_lifecycle(p_id uuid,p_action text,p_expected_active boolean,p_expected_archive timestamptz)
returns text language sql volatile security invoker set search_path='' as $fn$
 select overback_private.product_lifecycle(p_id,p_action,p_expected_active,p_expected_archive)
$fn$;
revoke all on function overback_private.product_lifecycle(uuid,text,boolean,timestamptz),public.overback_product_lifecycle(uuid,text,boolean,timestamptz) from public,anon,authenticated;
grant execute on function overback_private.product_lifecycle(uuid,text,boolean,timestamptz),public.overback_product_lifecycle(uuid,text,boolean,timestamptz) to authenticated;


-- Read-only catalog workspace aggregates. Candidate, qualify with disposable replay.
create function overback_private.catalog_product_summary(p_ids uuid[])
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
begin
 if auth.uid() is null or not overback_private.catalog_manager() then raise exception 'catalog_access_denied' using errcode='42501';end if;
 if p_ids is null or cardinality(p_ids)>50 or array_position(p_ids,null::uuid) is not null then raise exception 'invalid_product_ids' using errcode='22023';end if;
 return coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'option_count',coalesce(v.n,0),'price_min',pr.low::text,'price_max',pr.high::text,'stock_total',coalesce(v.stock,0)::text,'available',coalesce(v.available,0)::text) order by p.id)
 from public.catalog_products p
 left join lateral (
  select count(*) n,sum(coalesce(b.quantity,0)) stock,sum(case when cv.active then coalesce(l.available,0) else 0 end) available
  from public.catalog_variants cv left join public.inventory_balances b on b.variant_id=cv.id
  left join lateral (select sum(greatest(il.quantity-overback_private.held_quantity(il.id),0)) available from public.inventory_lots il where il.variant_id=cv.id and il.quantity>0 and (il.expires_on is null or il.expires_on >= (statement_timestamp() at time zone 'Asia/Aden')::date)) l on true
  where cv.product_id=p.id
 ) v on true
 left join lateral (
  select min(cp.price_yer) low,max(cp.price_yer) high from public.catalog_variants cv join public.catalog_prices cp on cp.variant_id=cv.id join public.pricing_regions r on r.id=cp.region_id where cv.product_id=p.id and cv.active and cp.active and r.active
 ) pr on true
 where p.id=any(p_ids)),'[]'::jsonb);
end $fn$;
create function public.overback_catalog_product_summary(p_ids uuid[]) returns jsonb language sql stable security invoker set search_path='' as $fn$
 select overback_private.catalog_product_summary(p_ids)
$fn$;
revoke all on function overback_private.catalog_product_summary(uuid[]),public.overback_catalog_product_summary(uuid[]) from public,anon,authenticated;
grant execute on function overback_private.catalog_product_summary(uuid[]),public.overback_catalog_product_summary(uuid[]) to authenticated;


-- Atomic, product-scoped regional price edits. No fallback prices or implicit deletion.
create function overback_private.save_product_prices(p_product uuid,p_rows jsonb)
returns integer language plpgsql volatile security invoker set search_path='' as $fn$
declare item jsonb;v uuid;r uuid;old_price text;new_price text;old_active boolean;current_price numeric;current_active boolean;n integer:=0;
begin
 if auth.uid() is null or not overback_private.catalog_manager() then raise exception 'catalog_access_denied' using errcode='42501';end if;
 if jsonb_typeof(p_rows) is distinct from 'array' then raise exception 'invalid_price_matrix' using errcode='22023';end if;
 if jsonb_array_length(p_rows) not between 1 and 200 then raise exception 'invalid_price_matrix' using errcode='22023';end if;
 perform 1 from public.catalog_products where id=p_product and archived_at is null for update;
 if not found then raise exception 'product_changed' using errcode='40001';end if;
 if (select count(distinct (value->>'variant_id',value->>'region_id')) from jsonb_array_elements(p_rows))<>jsonb_array_length(p_rows) then raise exception 'duplicate_price_cells' using errcode='22023';end if;
 for item in select value from jsonb_array_elements(p_rows) order by value->>'variant_id',value->>'region_id' loop
  if jsonb_typeof(item) is distinct from 'object' or not(item ?& array['variant_id','region_id','expected','expected_active','price']) then raise exception 'invalid_price_cell' using errcode='22023';end if;
  v:=(item->>'variant_id')::uuid;r:=(item->>'region_id')::uuid;old_price:=item->>'expected';new_price:=item->>'price';old_active:=(item->>'expected_active')::boolean;
  if new_price is null or new_price !~ '^[1-9][0-9]{0,11}$' or (old_price is not null and old_price !~ '^[1-9][0-9]{0,11}$') or ((old_price is null)<>(old_active is null)) then raise exception 'invalid_price_cell' using errcode='22023';end if;
  if not exists(select 1 from public.catalog_variants cv where cv.id=v and cv.product_id=p_product) or not exists(select 1 from public.pricing_regions pr where pr.id=r and pr.active) then raise exception 'invalid_price_scope' using errcode='22023';end if;
  select price_yer,active into current_price,current_active from public.catalog_prices where variant_id=v and region_id=r for update;
  if found then
   if current_price::text is distinct from old_price or current_active is distinct from old_active then raise exception 'price_changed' using errcode='40001';end if;
   update public.catalog_prices set price_yer=new_price::numeric where variant_id=v and region_id=r;
  else
   if old_price is not null then raise exception 'price_changed' using errcode='40001';end if;
   insert into public.catalog_prices(variant_id,region_id,price_yer,active) values(v,r,new_price::numeric,true) on conflict(variant_id,region_id) do nothing;
   if not found then raise exception 'price_changed' using errcode='40001';end if;
  end if;
  n:=n+1;
 end loop;
 return n;
end $fn$;
create function public.overback_save_product_prices(p_product uuid,p_rows jsonb) returns integer language sql volatile security invoker set search_path='' as $fn$
 select overback_private.save_product_prices(p_product,p_rows)
$fn$;
revoke all on function overback_private.save_product_prices(uuid,jsonb),public.overback_save_product_prices(uuid,jsonb) from public,anon,authenticated;
grant execute on function overback_private.save_product_prices(uuid,jsonb),public.overback_save_product_prices(uuid,jsonb) to authenticated;


-- Candidate: preserve legacy option IDs, prices, stock and orders.
-- Structured combinations only; legacy free-form names remain editable.
create function overback_private.guard_structured_variant()
returns trigger language plpgsql volatile security invoker set search_path='' as $fn$
begin
 if tg_op='UPDATE' then
  if row(new.color_ar,new.size_ar,new.capacity_ar,new.material_ar) is not distinct from row(old.color_ar,old.size_ar,old.capacity_ar,old.material_ar) then return new;end if;
 end if;
 perform 1 from public.catalog_products where id=new.product_id and archived_at is null for update;
 if not found then raise exception 'product_changed' using errcode='40001';end if;
 if coalesce(new.color_ar,new.size_ar,new.capacity_ar,new.material_ar) is not null and exists(
  select 1 from public.catalog_variants v where v.product_id=new.product_id and v.id<>new.id
   and row(lower(btrim(v.color_ar)),lower(btrim(v.size_ar)),lower(btrim(v.capacity_ar)),lower(btrim(v.material_ar)))
       is not distinct from row(lower(btrim(new.color_ar)),lower(btrim(new.size_ar)),lower(btrim(new.capacity_ar)),lower(btrim(new.material_ar)))
 ) then raise exception 'duplicate_option' using errcode='23505';end if;
 return new;
end $fn$;
create trigger catalog_guard_structured_variant before insert or update of color_ar,size_ar,capacity_ar,material_ar on public.catalog_variants
 for each row execute function overback_private.guard_structured_variant();
create function overback_private.generate_product_options(p_product uuid,p_simple boolean,p_rows jsonb)
returns integer language plpgsql volatile security invoker set search_path='' as $fn$
declare item jsonb;c text;s text;a text;m text;label text;n integer:=0;
begin
 if auth.uid() is null or not overback_private.catalog_manager() then raise exception 'catalog_access_denied' using errcode='42501';end if;
 if p_simple is null or jsonb_typeof(p_rows) is distinct from 'array' then raise exception 'invalid_options' using errcode='22023';end if;
 perform 1 from public.catalog_products where id=p_product and archived_at is null for update;
 if not found then raise exception 'product_changed' using errcode='40001';end if;
 if p_simple then
  if jsonb_array_length(p_rows)<>0 or exists(select 1 from public.catalog_variants where product_id=p_product) then raise exception 'product_already_has_options' using errcode='22023';end if;
  insert into public.catalog_variants(product_id,sku,name_ar,active) values(p_product,'SKU-'||replace(gen_random_uuid()::text,'-',''),'قياسي',true);
  return 1;
 end if;
 if jsonb_array_length(p_rows) not between 1 and 50 then raise exception 'invalid_options' using errcode='22023';end if;
 for item in select value from jsonb_array_elements(p_rows) loop
  if jsonb_typeof(item) is distinct from 'object' or not(item ?& array['color_ar','size_ar','capacity_ar','material_ar']) then raise exception 'invalid_option' using errcode='22023';end if;
  c:=nullif(btrim(item->>'color_ar'),'');s:=nullif(btrim(item->>'size_ar'),'');a:=nullif(btrim(item->>'capacity_ar'),'');m:=nullif(btrim(item->>'material_ar'),'');
  label:=concat_ws(' / ',c,s,a,m);
  if label='' or char_length(label)>120 or greatest(char_length(c),char_length(s),char_length(a),char_length(m))>80 then raise exception 'invalid_option' using errcode='22023';end if;
  insert into public.catalog_variants(product_id,sku,name_ar,active,color_ar,size_ar,capacity_ar,material_ar)
  values(p_product,'SKU-'||replace(gen_random_uuid()::text,'-',''),label,true,c,s,a,m);
  n:=n+1;
 end loop;
 return n;
end $fn$;
create function public.overback_generate_product_options(p_product uuid,p_simple boolean,p_rows jsonb)
returns integer language sql volatile security invoker set search_path='' as $fn$
 select overback_private.generate_product_options(p_product,p_simple,p_rows)
$fn$;
revoke all on function overback_private.guard_structured_variant(),overback_private.generate_product_options(uuid,boolean,jsonb),public.overback_generate_product_options(uuid,boolean,jsonb) from public,anon,authenticated;
grant execute on function overback_private.generate_product_options(uuid,boolean,jsonb),public.overback_generate_product_options(uuid,boolean,jsonb) to authenticated;


-- Conservative cleanup: existing products have unknown publication history.
-- Only newly created, never-published drafts qualify for physical option/price removal.
alter table public.catalog_products add column cleanup_eligible boolean not null default false;
alter table public.catalog_products alter column cleanup_eligible set default true;
create function overback_private.mark_product_publication() returns trigger language plpgsql set search_path='' as $fn$
begin
 if new.active then new.cleanup_eligible:=false;
 elsif tg_op='UPDATE' then new.cleanup_eligible:=old.cleanup_eligible;
 end if;
 return new;
end $fn$;
create trigger catalog_mark_publication before insert or update on public.catalog_products for each row execute function overback_private.mark_product_publication();
revoke all on function overback_private.mark_product_publication() from public,anon,authenticated;
-- Lock variant identities referenced by coupon groups against concurrent deletion.
create or replace function overback_private.check_promotion_group_references()
returns trigger language plpgsql security invoker set search_path='' as $fn$
declare v uuid;
begin
 if not overback_private.valid_promotion_group(new.group_requirements) then raise exception 'invalid_promotion_group' using errcode='22023';end if;
 for v in select (g->>'variant_id')::uuid from jsonb_array_elements(new.group_requirements) g order by 1 loop
  perform 1 from public.catalog_variants where id=v for key share;
  if not found then raise exception 'promotion_group_variant_missing' using errcode='23503';end if;
 end loop;
 return new;
end $fn$;
create function overback_private.catalog_option_lifecycle(p_product uuid,p_variant uuid,p_region uuid,p_action text,p_expected_active boolean,p_expected_price text)
returns text language plpgsql volatile security definer set search_path='' as $fn$
declare p public.catalog_products%rowtype;v public.catalog_variants%rowtype;pr public.catalog_prices%rowtype;
begin
 if auth.uid() is null or not overback_private.catalog_manager() then raise exception 'catalog_access_denied' using errcode='42501';end if;
 if p_expected_active is null or p_action is null or p_action not in ('toggle','delete') or p_product is null or p_variant is null then raise exception 'invalid_option_action' using errcode='22023';end if;
 select * into p from public.catalog_products where id=p_product and archived_at is null for update;
 if not found then raise exception 'product_changed' using errcode='40001';end if;
 select * into v from public.catalog_variants where id=p_variant and product_id=p_product for update;
 if not found then raise exception 'option_changed' using errcode='40001';end if;
 if p_region is null then
  if p_expected_price is not null or v.active is distinct from p_expected_active then raise exception 'option_changed' using errcode='40001';end if;
  if p_action='toggle' then
   update public.catalog_variants set active=not v.active where id=v.id;
   return case when v.active then 'disabled' else 'enabled' end;
  end if;
 else
  select * into pr from public.catalog_prices where variant_id=v.id and region_id=p_region for update;
  if not found or pr.active is distinct from p_expected_active or pr.price_yer::text is distinct from p_expected_price then raise exception 'option_changed' using errcode='40001';end if;
  if p_action='toggle' then
   update public.catalog_prices set active=not pr.active where variant_id=v.id and region_id=p_region;
   return case when pr.active then 'disabled' else 'enabled' end;
  end if;
 end if;
 if p.active or not p.cleanup_eligible or p_expected_active or v.active then raise exception 'option_cleanup_restricted' using errcode='22023';end if;
 -- Even zero-quantity accounting records and inactive campaigns are retained.
 if exists(select 1 from public.inventory_balances b where b.variant_id=v.id)
 or exists(select 1 from public.inventory_lots l where l.variant_id=v.id)
 or exists(select 1 from public.inventory_movements m where m.variant_id=v.id)
 or exists(select 1 from public.customer_order_lines l where l.variant_id=v.id)
 or exists(select 1 from public.promotion_campaigns c where c.group_requirements @> jsonb_build_array(jsonb_build_object('variant_id',v.id::text)))
 then raise exception 'option_has_dependencies' using errcode='22023';end if;
 if p_region is not null then
  delete from public.catalog_prices where variant_id=v.id and region_id=p_region;
 else
  if exists(select 1 from public.catalog_prices where variant_id=v.id) then raise exception 'option_has_dependencies' using errcode='22023';end if;
  begin
   delete from public.catalog_variants where id=v.id;
  exception when foreign_key_violation then raise exception 'option_has_dependencies' using errcode='22023';end;
 end if;
 return 'deleted';
end $fn$;
create function public.overback_catalog_option_lifecycle(p_product uuid,p_variant uuid,p_region uuid,p_action text,p_expected_active boolean,p_expected_price text)
returns text language sql volatile security invoker set search_path='' as $fn$
 select overback_private.catalog_option_lifecycle(p_product,p_variant,p_region,p_action,p_expected_active,p_expected_price)
$fn$;
revoke all on function overback_private.catalog_option_lifecycle(uuid,uuid,uuid,text,boolean,text),public.overback_catalog_option_lifecycle(uuid,uuid,uuid,text,boolean,text) from public,anon,authenticated;
grant execute on function overback_private.catalog_option_lifecycle(uuid,uuid,uuid,text,boolean,text),public.overback_catalog_option_lifecycle(uuid,uuid,uuid,text,boolean,text) to authenticated;


-- Candidate only. Existing fixed attributes and variant IDs remain untouched.
alter table public.catalog_variants add column custom_attributes jsonb
 check(custom_attributes is null or jsonb_typeof(custom_attributes)='array');
-- No new direct client write grant for custom_attributes. The RPC owns creation.
create function overback_private.generate_custom_product_options(p_product uuid,p_rows jsonb)
returns integer language plpgsql volatile security definer set search_path='' as $fn$
declare item jsonb;pair jsonb;axis text;val text;names text[];expected_names text[];label text;normalized jsonb;seen jsonb[]:=array[]::jsonb[];n integer:=0;existing_count integer;existing_row jsonb;display_names text[];expected_display_names text[];
begin
 if auth.uid() is null or not overback_private.catalog_manager() then raise exception 'catalog_access_denied' using errcode='42501';end if;
 if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) not between 1 and 50 then raise exception 'invalid_options' using errcode='22023';end if;
 perform 1 from public.catalog_products where id=p_product and archived_at is null and not active for update;
 if not found then raise exception 'product_changed' using errcode='40001';end if;
 select count(*) into existing_count from public.catalog_variants where product_id=p_product;
 if existing_count+jsonb_array_length(p_rows)>50 or exists(select 1 from public.catalog_variants where product_id=p_product and custom_attributes is null) then raise exception 'product_already_has_options' using errcode='40001';end if;
 for existing_row in select custom_attributes from public.catalog_variants where product_id=p_product loop
  select array_agg(value->>'name' order by ord),jsonb_agg(jsonb_build_object('name',lower(value->>'name'),'value',lower(value->>'value')) order by ord) into display_names,normalized from jsonb_array_elements(existing_row) with ordinality as entries(value,ord);
  if expected_display_names is null then expected_display_names:=display_names;end if;
  if display_names is distinct from expected_display_names then raise exception 'inconsistent_custom_axes' using errcode='40001';end if;
  seen:=array_append(seen,normalized);
 end loop;
 for item in select value from jsonb_array_elements(p_rows) loop
  if jsonb_typeof(item) is distinct from 'array' or jsonb_array_length(item) not between 1 and 4 then raise exception 'invalid_option' using errcode='22023';end if;
  names:=array[]::text[];display_names:=array[]::text[];label:='';normalized:='[]'::jsonb;
  for pair in select value from jsonb_array_elements(item) loop
   if jsonb_typeof(pair) is distinct from 'object' or jsonb_typeof(pair->'name') is distinct from 'string' or jsonb_typeof(pair->'value') is distinct from 'string' then raise exception 'invalid_option' using errcode='22023';end if;
   axis:=btrim(pair->>'name');val:=btrim(pair->>'value');
   if char_length(axis) not between 1 and 40 or char_length(val) not between 1 and 80 or axis ~ '[[:cntrl:]]' or val ~ '[[:cntrl:]]' or lower(axis)=any(names) then raise exception 'invalid_option' using errcode='22023';end if;
   names:=array_append(names,lower(axis));display_names:=array_append(display_names,axis);
   label:=concat_ws(' / ',nullif(label,''),axis||': '||val);
   normalized:=normalized||jsonb_build_array(jsonb_build_object('name',lower(axis),'value',lower(val)));
  end loop;
  if expected_names is null then expected_names:=names;end if;
  if expected_display_names is null then expected_display_names:=display_names;end if;
  if display_names is distinct from expected_display_names or names is distinct from expected_names or char_length(label)>120 then raise exception 'invalid_option' using errcode='22023';end if;
  if normalized=any(seen) then raise exception 'duplicate_option' using errcode='23505';end if;
  seen:=array_append(seen,normalized);
  insert into public.catalog_variants(product_id,sku,name_ar,active,custom_attributes)
  values(p_product,'SKU-'||replace(gen_random_uuid()::text,'-',''),label,true,
   (select jsonb_agg(jsonb_build_object('name',btrim(value->>'name'),'value',btrim(value->>'value')) order by ord) from jsonb_array_elements(item) with ordinality as entries(value,ord)));
  n:=n+1;
 end loop;
 return n;
end $fn$;
create function public.overback_generate_custom_product_options(p_product uuid,p_rows jsonb) returns integer language sql volatile security invoker set search_path='' as $fn$
 select overback_private.generate_custom_product_options(p_product,p_rows)
$fn$;
revoke all on function overback_private.generate_custom_product_options(uuid,jsonb),public.overback_generate_custom_product_options(uuid,jsonb) from public,anon,authenticated;
grant execute on function overback_private.generate_custom_product_options(uuid,jsonb),public.overback_generate_custom_product_options(uuid,jsonb) to authenticated;

-- Once the custom set exists, prevent legacy insertion or fixed-attribute edits
-- from changing its interpretation. Ordinary price/stock/visibility edits remain valid.
create function overback_private.guard_custom_option_family()
returns trigger language plpgsql volatile security invoker set search_path='' as $fn$
begin
 perform 1 from public.catalog_products where id=new.product_id and archived_at is null for update;
 if not found then raise exception 'product_changed' using errcode='40001';end if;
 if new.custom_attributes is not null then
  if coalesce(new.color_ar,new.size_ar,new.capacity_ar,new.material_ar) is not null or exists(select 1 from public.catalog_variants v where v.product_id=new.product_id and v.id<>new.id and v.custom_attributes is null) then raise exception 'mixed_option_family' using errcode='22023';end if;
 elsif exists(select 1 from public.catalog_variants v where v.product_id=new.product_id and v.id<>new.id and v.custom_attributes is not null) then raise exception 'mixed_option_family' using errcode='22023';
 end if;
 return new;
end $fn$;
create trigger catalog_guard_custom_family before insert or update of color_ar,size_ar,capacity_ar,material_ar,custom_attributes on public.catalog_variants for each row execute function overback_private.guard_custom_option_family();
revoke all on function overback_private.guard_custom_option_family() from public,anon,authenticated;


-- Candidate: preserve old import RPC for deployments without custom attributes.
create function public.overback_import_catalog_drafts_v2(p_rows jsonb)
returns integer language plpgsql volatile security invoker set search_path='' as $fn$
declare item jsonb;v jsonb;pair jsonb;product uuid;total integer:=0;custom_count integer;payload jsonb;canonical jsonb;affected integer;label text;
begin
 if auth.uid() is null or not overback_private.catalog_manager() then raise exception 'catalog_access_denied' using errcode='42501';end if;
 if jsonb_typeof(p_rows) is distinct from 'array' or octet_length(p_rows::text)>240000 then raise exception 'invalid_catalog_import' using errcode='22023';end if;
 if jsonb_array_length(p_rows) not between 1 and 30 then raise exception 'invalid_catalog_import' using errcode='22023';end if;
 for item in select value from jsonb_array_elements(p_rows) loop
  if jsonb_typeof(item) is distinct from 'object' or not item ?& array['category_id','name_ar','description','variants'] or (item-array['category_id','name_ar','description','variants'])<>'{}'::jsonb or jsonb_typeof(item->'category_id') is distinct from 'string' or jsonb_typeof(item->'name_ar') is distinct from 'string' or jsonb_typeof(item->'description') is distinct from 'string' or jsonb_typeof(item->'variants') is distinct from 'array' then raise exception 'invalid_catalog_import' using errcode='22023';end if;
  if char_length(btrim(item->>'name_ar')) not between 1 and 180 or char_length(item->>'description')>4000 or jsonb_array_length(item->'variants') not between 1 and 50 then raise exception 'invalid_catalog_import' using errcode='22023';end if;
  total:=total+jsonb_array_length(item->'variants');
  if total>100 then raise exception 'catalog_import_limit' using errcode='22023';end if;
  select count(*) into custom_count from jsonb_array_elements(item->'variants') where value ? 'custom_attributes';
  if custom_count=0 then
   perform public.overback_import_catalog_drafts(jsonb_build_array(item));
   continue;
  end if;
  if custom_count<>jsonb_array_length(item->'variants') then raise exception 'mixed_option_family' using errcode='22023';end if;
  payload:='[]'::jsonb;
  for v in select value from jsonb_array_elements(item->'variants') loop
   if jsonb_typeof(v) is distinct from 'object' or not v ?& array['name_ar','sku','barcode','custom_attributes'] or (v-array['name_ar','sku','barcode','custom_attributes'])<>'{}'::jsonb or jsonb_typeof(v->'name_ar') is distinct from 'string' or jsonb_typeof(v->'sku') is distinct from 'string' or jsonb_typeof(v->'barcode') not in ('string','null') or jsonb_typeof(v->'custom_attributes') is distinct from 'array' then raise exception 'invalid_catalog_variant' using errcode='22023';end if;
   if coalesce(v->>'sku','') !~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$' or ((v->>'barcode') is not null and (v->>'barcode') !~ '^[0-9A-Za-z_-]{1,64}$') then raise exception 'invalid_catalog_variant' using errcode='22023';end if;
   for pair in select value from jsonb_array_elements(v->'custom_attributes') loop
    if jsonb_typeof(pair) is distinct from 'object' or not pair ?& array['name','value'] or (pair-array['name','value'])<>'{}'::jsonb or jsonb_typeof(pair->'name') is distinct from 'string' or jsonb_typeof(pair->'value') is distinct from 'string' then raise exception 'invalid_option' using errcode='22023';end if;
   end loop;
   select string_agg(btrim(value->>'name')||': '||btrim(value->>'value'),' / ' order by ord) into label from jsonb_array_elements(v->'custom_attributes') with ordinality as entries(value,ord);
   if label is null or btrim(v->>'name_ar') is distinct from label then raise exception 'invalid_option_name' using errcode='22023';end if;
   payload:=payload||jsonb_build_array(v->'custom_attributes');
  end loop;
  insert into public.catalog_products(category_id,name_ar,description,active) values((item->>'category_id')::uuid,btrim(item->>'name_ar'),item->>'description',false) returning id into product;
  if public.overback_generate_custom_product_options(product,payload)<>custom_count then raise exception 'catalog_import_count_mismatch';end if;
  for v in select value from jsonb_array_elements(item->'variants') loop
   select jsonb_agg(jsonb_build_object('name',btrim(value->>'name'),'value',btrim(value->>'value')) order by ord) into canonical from jsonb_array_elements(v->'custom_attributes') with ordinality as entries(value,ord);
   update public.catalog_variants set sku=v->>'sku',barcode=v->>'barcode',active=false where product_id=product and custom_attributes=canonical;
   get diagnostics affected=row_count;
   if affected<>1 then raise exception 'catalog_import_count_mismatch';end if;
  end loop;
 end loop;
 return total;
end $fn$;
revoke all on function public.overback_import_catalog_drafts_v2(jsonb) from public,anon,authenticated;
grant execute on function public.overback_import_catalog_drafts_v2(jsonb) to authenticated;


-- Candidate. Correct draft values without changing the variant identity or historical data.
create function overback_private.correct_custom_option(p_product uuid,p_variant uuid,p_expected jsonb,p_values jsonb)
returns text language plpgsql volatile security definer set search_path='' as $fn$
declare p public.catalog_products%rowtype;v public.catalog_variants%rowtype;pair jsonb;idx integer:=0;axis text;val text;label text:='';canonical jsonb:='[]'::jsonb;normalized jsonb:='[]'::jsonb;
begin
 if auth.uid() is null or not overback_private.catalog_manager() then raise exception 'catalog_access_denied' using errcode='42501';end if;
 if p_product is null or p_variant is null or jsonb_typeof(p_expected) is distinct from 'array' or jsonb_typeof(p_values) is distinct from 'array' or jsonb_array_length(p_values) not between 1 and 4 then raise exception 'invalid_option' using errcode='22023';end if;
 select * into p from public.catalog_products where id=p_product and archived_at is null for update;
 if not found then raise exception 'product_changed' using errcode='40001';end if;
 select * into v from public.catalog_variants where id=p_variant and product_id=p_product for update;
 if not found or v.custom_attributes is null or v.custom_attributes is distinct from p_expected then raise exception 'option_changed' using errcode='40001';end if;
 if p.active or not p.cleanup_eligible then raise exception 'option_identity_retained' using errcode='22023';end if;
 if jsonb_array_length(p_values)<>jsonb_array_length(v.custom_attributes) then raise exception 'invalid_option' using errcode='22023';end if;
 if exists(select 1 from public.catalog_prices where variant_id=v.id)
 or exists(select 1 from public.inventory_balances where variant_id=v.id)
 or exists(select 1 from public.inventory_lots where variant_id=v.id)
 or exists(select 1 from public.inventory_movements where variant_id=v.id)
 or exists(select 1 from public.customer_order_lines where variant_id=v.id)
 or exists(select 1 from public.promotion_campaigns c where c.group_requirements @> jsonb_build_array(jsonb_build_object('variant_id',v.id::text)))
 then raise exception 'option_has_dependencies' using errcode='22023';end if;
 for pair in select value from jsonb_array_elements(p_values) loop
  if jsonb_typeof(pair) is distinct from 'object' or not pair ?& array['name','value'] or (pair-array['name','value'])<>'{}'::jsonb or jsonb_typeof(pair->'name') is distinct from 'string' or jsonb_typeof(pair->'value') is distinct from 'string' then raise exception 'invalid_option' using errcode='22023';end if;
  axis:=btrim(pair->>'name');val:=btrim(pair->>'value');
  if axis is distinct from (v.custom_attributes->idx->>'name') or char_length(axis) not between 1 and 40 or char_length(val) not between 1 and 80 or axis ~ '[[:cntrl:]]' or val ~ '[[:cntrl:]]' then raise exception 'invalid_option' using errcode='22023';end if;
  label:=concat_ws(' / ',nullif(label,''),axis||': '||val);
  canonical:=canonical||jsonb_build_array(jsonb_build_object('name',axis,'value',val));
  normalized:=normalized||jsonb_build_array(jsonb_build_object('name',lower(axis),'value',lower(val)));
  idx:=idx+1;
 end loop;
 if char_length(label)>120 then raise exception 'invalid_option' using errcode='22023';end if;
 if canonical=v.custom_attributes then return 'unchanged';end if;
 if exists(select 1 from public.catalog_variants other where other.product_id=p_product and other.id<>v.id and other.custom_attributes is not null and
  (select jsonb_agg(jsonb_build_object('name',lower(value->>'name'),'value',lower(value->>'value')) order by ord) from jsonb_array_elements(other.custom_attributes) with ordinality as e(value,ord))=normalized)
 then raise exception 'duplicate_option' using errcode='23505';end if;
 update public.catalog_variants set custom_attributes=canonical,name_ar=label where id=v.id;
 return 'corrected';
end $fn$;
create function public.overback_correct_custom_option(p_product uuid,p_variant uuid,p_expected jsonb,p_values jsonb)
returns text language sql volatile security invoker set search_path='' as $fn$
 select overback_private.correct_custom_option(p_product,p_variant,p_expected,p_values)
$fn$;
revoke all on function overback_private.correct_custom_option(uuid,uuid,jsonb,jsonb),public.overback_correct_custom_option(uuid,uuid,jsonb,jsonb) from public,anon,authenticated;
grant execute on function overback_private.correct_custom_option(uuid,uuid,jsonb,jsonb),public.overback_correct_custom_option(uuid,uuid,jsonb,jsonb) to authenticated;
-- Prevent bypass via the legacy generic name update: custom display names derive from axes.
create function overback_private.guard_custom_option_name() returns trigger language plpgsql security invoker set search_path='' as $fn$
declare label text;
begin
 if new.custom_attributes is not null then
  select string_agg((value->>'name')||': '||(value->>'value'),' / ' order by ord) into label from jsonb_array_elements(new.custom_attributes) with ordinality as e(value,ord);
  if new.name_ar is distinct from label then raise exception 'invalid_option_name' using errcode='22023';end if;
 end if;
 return new;
end $fn$;
create trigger catalog_guard_custom_name before insert or update of name_ar,custom_attributes on public.catalog_variants for each row execute function overback_private.guard_custom_option_name();
revoke all on function overback_private.guard_custom_option_name() from public,anon,authenticated;


-- Candidate only; keep all existing category IDs and dependent records.
create function overback_private.category_summary(p_ids uuid[])
returns table(id uuid,product_count bigint,active_count bigint,has_dependencies boolean)
language plpgsql stable security definer set search_path='' as $fn$
begin
 if auth.uid() is null or not overback_private.catalog_manager() then raise exception 'catalog_access_denied' using errcode='42501';end if;
 if p_ids is null or cardinality(p_ids) not between 1 and 50 or array_position(p_ids,null::uuid) is not null then raise exception 'invalid_categories' using errcode='22023';end if;
 return query select c.id,(select count(*) from public.catalog_products p where p.category_id=c.id),
 (select count(*) from public.catalog_products p where p.category_id=c.id and p.active),
 exists(select 1 from public.catalog_products p where p.category_id=c.id)
 or exists(select 1 from public.home_banners b where b.category_id=c.id)
 or exists(select 1 from public.home_product_sections h where h.category_id=c.id)
 or exists(select 1 from overback_private.return_policies r where r.category_id=c.id)
 from public.catalog_categories c where c.id=any(p_ids);
end $fn$;
create function public.overback_category_summary(p_ids uuid[])
returns table(id uuid,product_count bigint,active_count bigint,has_dependencies boolean)
language sql stable security invoker set search_path='' as $fn$
 select * from overback_private.category_summary(p_ids)
$fn$;
create function overback_private.delete_unused_category(p_id uuid,p_expected_name text,p_expected_order integer)
returns text language plpgsql volatile security definer set search_path='' as $fn$
declare c public.catalog_categories%rowtype;
begin
 if auth.uid() is null or not overback_private.catalog_manager() then raise exception 'catalog_access_denied' using errcode='42501';end if;
 if p_id is null or p_expected_name is null or p_expected_order is null then raise exception 'invalid_category' using errcode='22023';end if;
 select * into c from public.catalog_categories where id=p_id for update;
 if not found or c.active or c.name_ar is distinct from p_expected_name or c.sort_order is distinct from p_expected_order then raise exception 'category_changed' using errcode='40001';end if;
 if exists(select 1 from public.catalog_products p where p.category_id=c.id)
 or exists(select 1 from public.home_banners b where b.category_id=c.id)
 or exists(select 1 from public.home_product_sections h where h.category_id=c.id)
 or exists(select 1 from overback_private.return_policies r where r.category_id=c.id)
 then raise exception 'category_has_dependencies' using errcode='22023';end if;
 begin delete from public.catalog_categories where id=c.id;
 exception when foreign_key_violation then raise exception 'category_has_dependencies' using errcode='22023';end;
 return 'deleted';
end $fn$;
create function public.overback_delete_unused_category(p_id uuid,p_expected_name text,p_expected_order integer)
returns text language sql volatile security invoker set search_path='' as $fn$
 select overback_private.delete_unused_category(p_id,p_expected_name,p_expected_order)
$fn$;
-- Whole-list ordering with stale snapshot detection. Existing ID and active state are untouched.
create function public.overback_reorder_categories(p_expected uuid[],p_order uuid[])
returns integer language plpgsql volatile security invoker set search_path='' as $fn$
declare actual uuid[];item uuid;i integer:=0;
begin
 if auth.uid() is null or not overback_private.catalog_manager() then raise exception 'catalog_access_denied' using errcode='42501';end if;
 if p_expected is null or p_order is null or cardinality(p_expected) not between 1 and 50 or cardinality(p_order)<>cardinality(p_expected)
 or array_position(p_order,null::uuid) is not null or array_position(p_expected,null::uuid) is not null
 or (select count(distinct x) from unnest(p_order) x)<>cardinality(p_order) or not p_order @> p_expected or not p_expected @> p_order
 then raise exception 'invalid_category_order' using errcode='22023';end if;
 -- Serialize competing order edits; no global table lock or elevated privilege.
 perform 1 from public.catalog_categories order by id for update;
 select array_agg(id order by sort_order,id) into actual from public.catalog_categories;
 if actual is distinct from p_expected then raise exception 'category_changed' using errcode='40001';end if;
 foreach item in array p_order loop
  i:=i+1;update public.catalog_categories set sort_order=i*10 where id=item;
  if not found then raise exception 'category_changed' using errcode='40001';end if;
 end loop;
 return i;
end $fn$;
revoke all on function overback_private.category_summary(uuid[]),public.overback_category_summary(uuid[]),overback_private.delete_unused_category(uuid,text,integer),public.overback_delete_unused_category(uuid,text,integer),public.overback_reorder_categories(uuid[],uuid[]) from public,anon,authenticated;
grant execute on function overback_private.category_summary(uuid[]),public.overback_category_summary(uuid[]),overback_private.delete_unused_category(uuid,text,integer),public.overback_delete_unused_category(uuid,text,integer),public.overback_reorder_categories(uuid[],uuid[]) to authenticated;


-- Candidate search RPC; existing public offer projection remains the publication/price/stock boundary.
alter table public.catalog_products add column brand_name text check(brand_name is null or (char_length(brand_name) between 1 and 100 and brand_name=btrim(brand_name) and brand_name !~ '[[:cntrl:]]'));
grant insert(brand_name),update(brand_name) on public.catalog_products to authenticated;

create view public.catalog_search_offers with (security_invoker=true) as
select o.*,p.brand_name from public.catalog_offers_with_attributes o join public.catalog_products p on p.id=o.product_id where p.active;
revoke all on public.catalog_search_offers from public,anon,authenticated;
grant select on public.catalog_search_offers to anon,authenticated;
create function public.overback_catalog_search_normalize(value text)
returns text language sql immutable security invoker set search_path='' as $fn$
 select btrim(regexp_replace(translate(regexp_replace(lower(coalesce(value,'')), '[ً-ٰٟـ]', '', 'g'),'أإآٱى','ااااي'),'[^[:alnum:]ء-ي]+',' ','g'))
$fn$;

-- Bounded single-character edit or adjacent transposition for product-name tokens only.
create function public.overback_catalog_search_one_edit(a text,b text)
returns boolean language plpgsql immutable security invoker set search_path='' as $fn$
declare la integer:=char_length(a);lb integer:=char_length(b);i integer;
begin
 if a is null or b is null or least(la,lb)<4 or greatest(la,lb)>32 or abs(la-lb)>1 then return false;end if;
 for i in 1..least(la,lb) loop
  if substr(a,i,1)<>substr(b,i,1) then
   if la=lb then return substr(a,i+1)=substr(b,i+1) or (i<la and substr(a,i,1)=substr(b,i+1,1) and substr(a,i+1,1)=substr(b,i,1) and substr(a,i+2)=substr(b,i+2));end if;
   if la>lb then return substr(a,i+1)=substr(b,i);else return substr(a,i)=substr(b,i+1);end if;
  end if;
 end loop;
 return true;
end $fn$;

create function public.overback_catalog_search_score(product_name text,searchable text,query text)
returns integer language plpgsql immutable security invoker set search_path='' as $fn$
declare term text;name_text text;full_text text;needle text;points integer:=0;
begin
 if query is null or char_length(query)>100 then return 0;end if;
 needle:=public.overback_catalog_search_normalize(query);
 if needle='' then return 0;end if;
 name_text:=public.overback_catalog_search_normalize(product_name);full_text:=public.overback_catalog_search_normalize(searchable);
 if name_text=needle then return 1000;end if;
 if strpos(name_text,needle)=1 then return 800;end if;
 if strpos(name_text,needle)>0 then return 600;end if;
 for term in select distinct token from regexp_split_to_table(needle,' ') as t(token) loop
  if strpos(name_text,term)>0 then points:=points+30;
  elsif strpos(full_text,term)>0 then points:=points+10;
  elsif exists(select 1 from regexp_split_to_table(name_text,' ') as t(word) where public.overback_catalog_search_one_edit(word,term)) then points:=points+1;
  else return 0;end if;
 end loop;
 return least(points,500);
end $fn$;

create function public.overback_search_catalog_offers(p_region uuid,p_currency text,p_search text,p_category uuid default null,p_in_stock boolean default false,p_min numeric default null,p_max numeric default null,p_color text default null,p_size text default null,p_capacity text default null,p_material text default null,p_sort text default 'new',p_offset integer default 0)
returns jsonb language sql stable security invoker set search_path='' as $fn$
 with scored as materialized(
  select o.*,public.overback_catalog_search_score(o.product_name,concat_ws(' ',o.search_text,o.description,o.brand_name),p_search) as relevance
  from public.catalog_search_offers o
  where region_id=p_region and currency_code=p_currency and char_length(p_search) between 1 and 100
  and p_sort in ('new','low','high') and p_offset>=0
  and (p_category is null or category_id=p_category) and (not coalesce(p_in_stock,false) or in_stock)
  and (p_min is null or price_sort>=p_min) and (p_max is null or price_sort<=p_max)
  and (p_color is null or color_ar=p_color) and (p_size is null or size_ar=p_size)
  and (p_capacity is null or capacity_ar=p_capacity) and (p_material is null or material_ar=p_material)
 ), ranked as(
  select *,row_number() over(order by case when p_sort='low' then price_sort end asc,case when p_sort='high' then price_sort end desc,relevance desc,variant_id) as page_order
  from scored where relevance>0
 ), page as(
  select * from ranked where page_order>p_offset and page_order<=p_offset::bigint+25
 )
 select coalesce(jsonb_agg(jsonb_build_object(
  'variant_id',variant_id,'product_id',product_id,'category_id',category_id,'category_name',category_name,'product_name',product_name,
  'variant_name',variant_name,'brand_name',brand_name,'description',description,'image_url',image_url,'region_id',region_id,'currency_code',currency_code,
  'price_yer',price_yer,'display_price',display_price,'rate_id',rate_id,'in_stock',in_stock) order by page_order),'[]'::jsonb) from page
$fn$;

revoke all on function public.overback_catalog_search_normalize(text),public.overback_catalog_search_one_edit(text,text),public.overback_catalog_search_score(text,text,text),public.overback_search_catalog_offers(uuid,text,text,uuid,boolean,numeric,numeric,text,text,text,text,text,integer) from public,anon,authenticated;
grant execute on function public.overback_catalog_search_normalize(text),public.overback_catalog_search_one_edit(text,text),public.overback_catalog_search_score(text,text,text),public.overback_search_catalog_offers(uuid,text,text,uuid,boolean,numeric,numeric,text,text,text,text,text,integer) to anon,authenticated;

create function public.overback_catalog_attribute_choices_v2(p_region uuid,p_currency text,p_category uuid default null,p_search text default '',p_in_stock boolean default false,p_min numeric default null,p_max numeric default null)
returns jsonb language sql stable security invoker set search_path='' as $fn$
 with eligible as materialized(
 select distinct color_ar,size_ar,capacity_ar,material_ar from public.catalog_search_offers
 where region_id=p_region and currency_code=p_currency
 and (p_category is null or category_id=p_category)
 and (coalesce(p_search,'')='' or (char_length(p_search)<=100 and public.overback_catalog_search_score(product_name,concat_ws(' ',search_text,description,brand_name),p_search)>0))
 and (not coalesce(p_in_stock,false) or in_stock)
 and (p_min is null or price_sort>=p_min) and (p_max is null or price_sort<=p_max)
 ), vals as(
 select distinct x.field,x.value from eligible e cross join lateral(values
 ('color',e.color_ar),('size',e.size_ar),('capacity',e.capacity_ar),('material',e.material_ar)) x(field,value)
 where x.value is not null and char_length(x.value) between 1 and 80
 ), ranked as(select field,value,row_number() over(partition by field order by value collate "C") n from vals)
 select jsonb_build_object(
 'color',coalesce((select jsonb_agg(value order by n) from ranked where field='color' and n<=50),'[]'::jsonb),
 'size',coalesce((select jsonb_agg(value order by n) from ranked where field='size' and n<=50),'[]'::jsonb),
 'capacity',coalesce((select jsonb_agg(value order by n) from ranked where field='capacity' and n<=50),'[]'::jsonb),
 'material',coalesce((select jsonb_agg(value order by n) from ranked where field='material' and n<=50),'[]'::jsonb),
 'truncated',exists(select 1 from ranked where n>50))
$fn$;
revoke all on function public.overback_catalog_attribute_choices_v2(uuid,text,uuid,text,boolean,numeric,numeric) from public,anon,authenticated;
grant execute on function public.overback_catalog_attribute_choices_v2(uuid,text,uuid,text,boolean,numeric,numeric) to anon,authenticated;


-- Candidate; depends on catalog-search-relevance and home-discovery-signals proposals.
-- Public ranking exposes only positions for qualifying sales, never quantities or customers.
create function overback_private.browse_sales_rank(p_region uuid)
returns table(product_id uuid,sales_position bigint) language sql stable security definer set search_path='' as $fn$
 select v.product_id,row_number() over(order by sum(l.quantity) desc,v.product_id)
 from public.customer_orders o join overback_private.delivery_outcomes d on d.order_id=o.id and d.outcome='delivered'
 join public.customer_order_lines l on l.order_id=o.id join public.catalog_variants v on v.id=l.variant_id and v.active
 join public.catalog_products p on p.id=v.product_id and p.active join public.catalog_categories c on c.id=p.category_id and c.active
 join public.pricing_regions r on r.id=o.region_id and r.active
 where o.region_id=p_region and o.status='delivered' and d.created_at>=statement_timestamp()-interval '30 days'
 and not exists(select 1 from overback_private.customer_returns rr where rr.order_id=o.id)
 and exists(select 1 from public.catalog_prices pr where pr.variant_id=v.id and pr.region_id=p_region and pr.active)
 group by v.product_id having count(distinct o.customer_id)>=3
$fn$;
create function overback_private.browse_reductions(p_region uuid)
returns table(variant_id uuid,previous_yer numeric,percent numeric) language sql stable security definer set search_path='' as $fn$
 select h.variant_id,h.previous_price,100*(h.previous_price-h.observed_price)/h.previous_price
 from overback_private.catalog_price_observations h join public.catalog_prices pr on pr.variant_id=h.variant_id and pr.region_id=h.region_id and pr.active and pr.price_yer=h.observed_price
 join public.catalog_variants v on v.id=h.variant_id and v.active join public.catalog_products p on p.id=v.product_id and p.active
 join public.catalog_categories c on c.id=p.category_id and c.active join public.pricing_regions r on r.id=h.region_id and r.active
 where h.region_id=p_region and h.observed_active and h.previous_price>h.observed_price and h.reduced_at>=statement_timestamp()-interval '30 days'
$fn$;
revoke all on function overback_private.browse_sales_rank(uuid),overback_private.browse_reductions(uuid) from public,anon,authenticated;
grant execute on function overback_private.browse_sales_rank(uuid),overback_private.browse_reductions(uuid) to anon,authenticated;

create function public.overback_browse_catalog(p_region uuid,p_currency text,p_search text default '',p_category uuid default null,p_in_stock boolean default false,p_min numeric default null,p_max numeric default null,p_brand text default null,p_color text default null,p_size text default null,p_capacity text default null,p_material text default null,p_sort text default 'new',p_offset integer default 0,p_signals boolean default false,p_reviews boolean default false)
returns jsonb language sql stable security invoker set search_path='' as $fn$
 with base as materialized(
 select o.*,p.created_at as product_created,case when coalesce(p_search,'')='' then 1 else public.overback_catalog_search_score(o.product_name,concat_ws(' ',o.search_text,o.description,o.brand_name),p_search) end as relevance
 from public.catalog_search_offers o join public.catalog_products p on p.id=o.product_id and p.active
 where o.region_id=p_region and o.currency_code=p_currency and char_length(coalesce(p_search,''))<=100 and p_offset>=0
 and p_sort in ('new','latest','low','high','popular','rating','discount')
 and (p_category is null or o.category_id=p_category)
 ), eligible as materialized(
 select * from base where relevance>0
 and (not coalesce(p_in_stock,false) or in_stock)
 and (p_min is null or display_price::numeric>=p_min) and (p_max is null or display_price::numeric<=p_max)
 and (p_brand is null or brand_name=p_brand) and (p_color is null or color_ar=p_color)
 and (p_size is null or size_ar=p_size) and (p_capacity is null or capacity_ar=p_capacity) and (p_material is null or material_ar=p_material)
 ), variant_counts as materialized(select o.product_id,count(*) as variant_count from public.catalog_search_offers o where o.region_id=p_region and o.currency_code=p_currency and o.product_id in(select product_id from eligible) group by o.product_id), sales as materialized(select * from overback_private.browse_sales_rank(p_region) where p_signals),
 reductions as materialized(select * from overback_private.browse_reductions(p_region) where p_signals and p_currency='YER'),
 summaries as materialized(select id,case when p_reviews then public.overback_product_review_summary(id) else '{}'::jsonb end as review from (select distinct product_id as id from eligible) q),
 variants as(
 select e.*,vc.variant_count,s.sales_position,rd.previous_yer,rd.percent,(sm.review->>'average')::numeric as average_rating,(sm.review->>'count')::bigint as review_count,
 row_number() over(partition by e.product_id order by e.in_stock desc,case when p_sort='discount' then rd.percent end desc nulls last,case when p_sort='high' then e.display_price::numeric end desc nulls last,e.display_price::numeric,e.variant_id) as representative
 from eligible e join variant_counts vc on vc.product_id=e.product_id left join sales s on s.product_id=e.product_id left join reductions rd on rd.variant_id=e.variant_id left join summaries sm on sm.id=e.product_id
 ), ranked as(
 select *,row_number() over(order by
 case when p_sort='popular' then sales_position end asc nulls last,
 case when p_sort='rating' then average_rating end desc nulls last,
 case when p_sort='rating' then review_count end desc nulls last,
 case when p_sort='discount' then percent end desc nulls last,
 case when p_sort='latest' then product_created end desc nulls last,
 case when p_sort='low' then display_price::numeric end asc nulls last,
 case when p_sort='high' then display_price::numeric end desc nulls last,
 relevance desc,product_created desc,product_id) as page_order
 from variants where representative=1
 ), page as(select * from ranked where page_order>p_offset and page_order<=p_offset::bigint+24),
 facet_values as(
 select distinct x.field,x.value from base b cross join lateral(values ('brand',b.brand_name),('color',b.color_ar),('size',b.size_ar),('capacity',b.capacity_ar),('material',b.material_ar)) x(field,value)
 where b.relevance>0 and x.value is not null
 ), facet_ranked as(select field,value,row_number() over(partition by field order by value collate "C") n from facet_values)
 select jsonb_build_object(
 'total',(select count(*) from ranked),
 'rows',coalesce((select jsonb_agg(jsonb_build_object('variant_id',variant_id,'product_id',product_id,'category_id',category_id,'category_name',category_name,'product_name',product_name,'variant_name',variant_name,'brand_name',brand_name,'description',description,'image_url',image_url,'region_id',region_id,'currency_code',currency_code,'price_yer',price_yer,'display_price',display_price,'rate_id',rate_id,'in_stock',in_stock,'variant_count',variant_count,'previous_yer',previous_yer::text,'review_average',average_rating::text,'review_count',review_count::text) order by page_order) from page),'[]'::jsonb),
 'facets',jsonb_build_object(
 'brand',coalesce((select jsonb_agg(value order by n) from facet_ranked where field='brand' and n<=50),'[]'::jsonb),
 'color',coalesce((select jsonb_agg(value order by n) from facet_ranked where field='color' and n<=50),'[]'::jsonb),
 'size',coalesce((select jsonb_agg(value order by n) from facet_ranked where field='size' and n<=50),'[]'::jsonb),
 'capacity',coalesce((select jsonb_agg(value order by n) from facet_ranked where field='capacity' and n<=50),'[]'::jsonb),
 'material',coalesce((select jsonb_agg(value order by n) from facet_ranked where field='material' and n<=50),'[]'::jsonb),
 'truncated',exists(select 1 from facet_ranked where n>50),
 'min_price',(select min(display_price::numeric)::text from base where relevance>0),
 'max_price',(select max(display_price::numeric)::text from base where relevance>0)),
 'available_sorts',jsonb_build_object('popular',exists(select 1 from ranked where sales_position is not null),'rating',exists(select 1 from ranked where review_count>0),'discount',exists(select 1 from ranked where percent>0)))
$fn$;
revoke all on function public.overback_browse_catalog(uuid,text,text,uuid,boolean,numeric,numeric,text,text,text,text,text,text,integer,boolean,boolean) from public,anon,authenticated;
grant execute on function public.overback_browse_catalog(uuid,text,text,uuid,boolean,numeric,numeric,text,text,text,text,text,text,integer,boolean,boolean) to anon,authenticated;
