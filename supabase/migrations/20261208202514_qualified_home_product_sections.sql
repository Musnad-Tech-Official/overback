-- Stage 15C: at most eight managed category shelves. Prices/products remain in the existing catalog.
create table public.home_product_sections(
 id uuid primary key default gen_random_uuid(),
 slot integer not null unique check(slot between 1 and 8),
 title text not null check(char_length(btrim(title)) between 1 and 100),
 category_id uuid not null references public.catalog_categories(id),
 region_id uuid references public.pricing_regions(id),
 in_stock_only boolean not null default true,
 active boolean not null default false,
 starts_at timestamptz,
 ends_at timestamptz,
 revision uuid not null default gen_random_uuid(),
 check(starts_at is null or ends_at is null or starts_at<ends_at)
);
alter table public.home_product_sections enable row level security;
revoke all on public.home_product_sections from public,anon,authenticated;
grant select on public.home_product_sections to anon,authenticated;
create policy visible_home_product_sections on public.home_product_sections for select to anon,authenticated using(
 active and (starts_at is null or starts_at<=statement_timestamp()) and (ends_at is null or ends_at>statement_timestamp())
 and exists(select 1 from public.catalog_categories c where c.id=category_id and c.active)
 and (region_id is null or exists(select 1 from public.pricing_regions r where r.id=region_id and r.active))
);
create function overback_private.manage_home_product_sections(p_actor uuid,p_action text,p_slot integer,p_expected uuid,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare a uuid:=auth.uid();prior public.home_product_sections%rowtype;title_value text;category_value uuid;region_value uuid;from_value timestamptz;to_value timestamptz;stock_value boolean;active_value boolean;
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
   if jsonb_typeof(p_data) is distinct from 'object' or not(p_data ?& array['title','category_id','region_id','in_stock_only','active','starts_at','ends_at']) or (p_data-array['title','category_id','region_id','in_stock_only','active','starts_at','ends_at'])<>'{}'::jsonb or jsonb_typeof(p_data->'title') is distinct from 'string' or jsonb_typeof(p_data->'active') is distinct from 'boolean' or jsonb_typeof(p_data->'in_stock_only') is distinct from 'boolean' then raise exception 'invalid_home_section_data' using errcode='22023';end if;
   title_value:=btrim(p_data->>'title');category_value:=(p_data->>'category_id')::uuid;region_value:=(p_data->>'region_id')::uuid;
   from_value:=(p_data->>'starts_at')::timestamptz;to_value:=(p_data->>'ends_at')::timestamptz;stock_value:=(p_data->>'in_stock_only')::boolean;active_value:=(p_data->>'active')::boolean;
   if char_length(title_value) not between 1 and 100 or category_value is null or not exists(select 1 from public.catalog_categories where id=category_value and (not active_value or active)) or (region_value is not null and not exists(select 1 from public.pricing_regions where id=region_value and (not active_value or active))) or (from_value is not null and to_value is not null and from_value>=to_value) then raise exception 'invalid_home_section_data' using errcode='22023';end if;
   insert into public.home_product_sections(slot,title,category_id,region_id,in_stock_only,active,starts_at,ends_at) values(p_slot,title_value,category_value,region_value,stock_value,active_value,from_value,to_value)
   on conflict(slot) do update set title=excluded.title,category_id=excluded.category_id,region_id=excluded.region_id,in_stock_only=excluded.in_stock_only,active=excluded.active,starts_at=excluded.starts_at,ends_at=excluded.ends_at,revision=gen_random_uuid();
  end if;
 end if;
 return coalesce((select jsonb_agg(to_jsonb(section) order by section.slot) from public.home_product_sections section),'[]'::jsonb);
end $fn$;
revoke all on function overback_private.manage_home_product_sections(uuid,text,integer,uuid,jsonb) from public,anon,authenticated;
grant execute on function overback_private.manage_home_product_sections(uuid,text,integer,uuid,jsonb) to authenticated;
create function public.overback_manage_home_product_sections(p_actor uuid,p_action text,p_slot integer default null,p_expected uuid default null,p_data jsonb default null)
returns jsonb language sql security invoker set search_path='' as $fn$ select overback_private.manage_home_product_sections(p_actor,p_action,p_slot,p_expected,p_data) $fn$;
revoke all on function public.overback_manage_home_product_sections(uuid,text,integer,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.overback_manage_home_product_sections(uuid,text,integer,uuid,jsonb) to authenticated;
