-- Specialist roles: support tickets and banner content only.
-- Preserve catalog_manager/payment_manager and all order, stock and finance policies.
create or replace function overback_private.support_staff()
returns boolean language sql stable security definer set search_path='' as $fn$
 select overback_private.checkout_customer() and exists(select 1 from public.staff_memberships where user_id=auth.uid() and active and role in ('owner','admin','support'))
$fn$;
revoke all on function overback_private.support_staff() from public,anon,authenticated;
create function overback_private.banner_manager()
returns boolean language sql stable security definer set search_path='' as $fn$
 select overback_private.catalog_manager() or (overback_private.checkout_customer() and exists(select 1 from public.staff_memberships where user_id=auth.uid() and active and role='content'))
$fn$;
revoke all on function overback_private.banner_manager() from public,anon,authenticated;
grant execute on function overback_private.banner_manager() to authenticated;
create policy home_banners_specialist_read on public.home_banners for select to authenticated using((select overback_private.banner_manager()));
create policy home_banners_specialist_insert on public.home_banners for insert to authenticated with check((select overback_private.banner_manager()));
create policy home_banners_specialist_update on public.home_banners for update to authenticated using((select overback_private.banner_manager())) with check((select overback_private.banner_manager()));
-- Additional storage access applies only to new immutable banner paths.
create policy banner_media_specialist_insert on storage.objects for insert to authenticated with check(
 bucket_id='catalog-media' and (select overback_private.banner_manager()) and name ~ '^banners/[0-9a-f-]{36}\.(webp|jpg|png)$'
);
