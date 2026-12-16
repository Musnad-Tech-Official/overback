-- Candidate: a deletion request does not itself erase a picture.
-- Restrict new avatar writes while a consumer request remains open.
create function overback_private.customer_avatar_writable()
returns boolean language sql stable security definer set search_path='' as $fn$
 select overback_private.checkout_customer() and not exists(
 select 1 from overback_private.account_deletion_requests d where d.user_id=auth.uid() and d.state in ('requested','reviewing'))
$fn$;
revoke all on function overback_private.customer_avatar_writable() from public,anon,authenticated;
grant execute on function overback_private.customer_avatar_writable() to authenticated;
alter policy customer_avatar_insert on storage.objects
with check(bucket_id='customer-avatars' and (select overback_private.customer_avatar_writable()) and name=(select auth.uid())::text||'/avatar');
alter policy customer_avatar_update on storage.objects
using(bucket_id='customer-avatars' and (select overback_private.customer_avatar_writable()) and name=(select auth.uid())::text||'/avatar')
with check(bucket_id='customer-avatars' and (select overback_private.customer_avatar_writable()) and name=(select auth.uid())::text||'/avatar');
-- Separate Boolean inventory for owner privacy review; existing strict preflight is unchanged.
create function overback_private.account_erasure_avatar_present(p_actor uuid,p_request uuid)
returns boolean language plpgsql stable security definer set search_path='' as $fn$
declare target uuid;
begin
 perform overback_private.account_erasure_preflight(p_actor,p_request);
 select user_id into target from overback_private.account_deletion_requests where id=p_request and state='reviewing';
 if not found then raise exception 'privacy_review_unavailable' using errcode='22023';end if;
 return exists(select 1 from storage.objects where bucket_id='customer-avatars' and name=target::text||'/avatar');
end $fn$;
create function public.overback_account_erasure_avatar_present(p_actor uuid,p_request uuid) returns boolean language sql stable security invoker set search_path='' as $fn$ select overback_private.account_erasure_avatar_present(p_actor,p_request) $fn$;
revoke all on function overback_private.account_erasure_avatar_present(uuid,uuid),public.overback_account_erasure_avatar_present(uuid,uuid) from public,anon,authenticated;
grant execute on function overback_private.account_erasure_avatar_present(uuid,uuid),public.overback_account_erasure_avatar_present(uuid,uuid) to authenticated;
