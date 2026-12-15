-- Candidate: product display content. Existing publication and staff RLS still apply.
create function overback_private.valid_product_gallery(p_urls text[])
returns boolean language sql immutable set search_path='' as $fn$
 select cardinality(p_urls)<=8 and coalesce(array_ndims(p_urls),1)=1
 and not exists(select 1 from unnest(p_urls) u where u is null or char_length(u)>2048 or u !~ '^https://[^[:space:]@]+(/[^[:space:]]*)?$')
 and cardinality(p_urls)=(select count(distinct u) from unnest(p_urls) u)
$fn$;
create function overback_private.valid_product_specs(p_specs text[])
returns boolean language sql immutable set search_path='' as $fn$
 select cardinality(p_specs)<=30 and coalesce(array_ndims(p_specs),1)=1
 and not exists(select 1 from unnest(p_specs) s where s is null or char_length(s) not between 3 and 300 or s !~ '^[^:]+:[[:space:]]*[^[:space:]].*$' or s ~ E'[\r\n]')
$fn$;
revoke all on function overback_private.valid_product_gallery(text[]),overback_private.valid_product_specs(text[]) from public,anon,authenticated;
grant execute on function overback_private.valid_product_gallery(text[]),overback_private.valid_product_specs(text[]) to authenticated;
alter table public.catalog_products add column gallery_urls text[] not null default '{}',
 add column specifications text[] not null default '{}',
 add constraint catalog_product_gallery_valid check(overback_private.valid_product_gallery(gallery_urls)),
 add constraint catalog_product_specs_valid check(overback_private.valid_product_specs(specifications));
grant insert(gallery_urls,specifications),update(gallery_urls,specifications) on public.catalog_products to authenticated;
