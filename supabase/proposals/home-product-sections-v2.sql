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
