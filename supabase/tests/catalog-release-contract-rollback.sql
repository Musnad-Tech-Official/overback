-- Exact installed-bundle smoke checks. The full behavioral rollback suites also
-- run independently in verify-hosted-commerce-upgrade.sh.
do $qa$
declare signature text;
begin
 if not exists(select 1 from public.catalog_products where id='a9000000-0000-4000-8000-000000000002' and active and archived_at is null and not cleanup_eligible and name_ar='QA legacy product' and description='existing description') then raise exception 'legacy product changed';end if;
 if not exists(select 1 from public.catalog_variants where id='a9000000-0000-4000-8000-000000000003' and active and sku='QA-LEGACY-CATALOG' and custom_attributes is null and image_url is null) then raise exception 'legacy option changed';end if;
 if not exists(select 1 from public.catalog_prices where variant_id='a9000000-0000-4000-8000-000000000003' and region_id='a9000000-0000-4000-8000-000000000004' and price_yer=12345 and active) then raise exception 'legacy price changed';end if;
 if not exists(select 1 from public.catalog_categories where id='a9000000-0000-4000-8000-000000000001' and active and sort_order=7) then raise exception 'legacy category changed';end if;
 foreach signature in array array[
  'public.overback_product_lifecycle(uuid,text,boolean,timestamptz)',
  'public.overback_catalog_product_summary(uuid[])',
  'public.overback_save_product_prices(uuid,jsonb)',
  'public.overback_generate_product_options(uuid,boolean,jsonb)',
  'public.overback_catalog_option_lifecycle(uuid,uuid,uuid,text,boolean,text)',
  'public.overback_generate_custom_product_options(uuid,jsonb)',
  'public.overback_import_catalog_drafts_v2(jsonb)',
  'public.overback_correct_custom_option(uuid,uuid,jsonb,jsonb)',
  'public.overback_category_summary(uuid[])',
  'public.overback_delete_unused_category(uuid,text,integer)',
  'public.overback_reorder_categories(uuid[],uuid[])',
  'public.overback_delete_inactive_banner(uuid,text)',
  'public.overback_delete_unused_product_draft(uuid,boolean,timestamptz)'
 ] loop
  if to_regprocedure(signature) is null then raise exception 'missing staff contract %',signature;end if;
  if has_function_privilege('anon',signature,'EXECUTE') or not has_function_privilege('authenticated',signature,'EXECUTE') then raise exception 'incorrect staff RPC grant %',signature;end if;
 end loop;
 if not has_function_privilege('anon','public.overback_product_public_information(uuid)','EXECUTE') then raise exception 'public product information unavailable';end if;
 if not has_function_privilege('anon','public.overback_product_variant_presentation(uuid,uuid,text)','EXECUTE') then raise exception 'public variant presentation unavailable';end if;
 if not exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname='catalog_search_offers' and 'security_invoker=true'=any(c.reloptions)) then raise exception 'search view security contract missing';end if;
end
$qa$;
