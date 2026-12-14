-- Guarded removal of inactive marketing banners. No broad DELETE grant or storage deletion.
create function overback_private.delete_inactive_banner(p_id uuid,p_expected_title text)
returns text language plpgsql volatile security definer set search_path='' as $fn$
declare b public.home_banners%rowtype;
begin
 if auth.uid() is null or not overback_private.banner_manager() then raise exception 'catalog_access_denied' using errcode='42501';end if;
 if p_id is null or p_expected_title is null then raise exception 'invalid_banner' using errcode='22023';end if;
 select * into b from public.home_banners where id=p_id for update;
 if not found or b.active or b.title is distinct from p_expected_title then raise exception 'banner_changed' using errcode='40001';end if;
 delete from public.home_banners where id=p_id;
 return 'deleted';
end $fn$;
create function public.overback_delete_inactive_banner(p_id uuid,p_expected_title text)
returns text language sql volatile security invoker set search_path='' as $fn$
 select overback_private.delete_inactive_banner(p_id,p_expected_title)
$fn$;
revoke all on function overback_private.delete_inactive_banner(uuid,text),public.overback_delete_inactive_banner(uuid,text) from public,anon,authenticated;
grant execute on function overback_private.delete_inactive_banner(uuid,text),public.overback_delete_inactive_banner(uuid,text) to authenticated;
