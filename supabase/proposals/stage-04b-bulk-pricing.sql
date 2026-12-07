-- Atomic updates of existing regional prices, no upsert or FX changes.
create function public.overback_update_regional_prices(p_region uuid,p_rows jsonb)
returns integer language plpgsql volatile security invoker set search_path='' as $fn$
declare r record; changed integer:=0;
begin
 if not overback_private.catalog_manager() then raise exception 'catalog_access_denied' using errcode='42501';end if;
 if p_region is null or jsonb_typeof(p_rows) is distinct from 'array' or octet_length(p_rows::text)>16000 then raise exception 'invalid_price_batch' using errcode='22023';end if;
 if jsonb_array_length(p_rows) not between 1 and 50 then raise exception 'invalid_price_batch' using errcode='22023';end if;
 if exists(select 1 from jsonb_array_elements(p_rows) x where jsonb_typeof(x) is distinct from 'object' or coalesce(x->>'variant_id','') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' or coalesce(x->>'expected','') !~ '^[1-9][0-9]{0,11}$' or coalesce(x->>'price','') !~ '^[1-9][0-9]{0,11}$') then raise exception 'invalid_price_batch' using errcode='22023';end if;
 if (select count(distinct x->>'variant_id') from jsonb_array_elements(p_rows) x)<>jsonb_array_length(p_rows) then raise exception 'duplicate_price_batch' using errcode='22023';end if;
 for r in select (x->>'variant_id')::uuid variant_id,(x->>'expected')::numeric expected,(x->>'price')::numeric price from jsonb_array_elements(p_rows) x order by 1 loop
  update public.catalog_prices set price_yer=r.price where region_id=p_region and variant_id=r.variant_id and price_yer=r.expected;
  if not found then raise exception 'price_batch_conflict' using errcode='40001';end if;
  changed:=changed+1;
 end loop;
 return changed;
end $fn$;
revoke all on function public.overback_update_regional_prices(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.overback_update_regional_prices(uuid,jsonb) to authenticated;
