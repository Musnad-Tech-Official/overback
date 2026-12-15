-- Read-only privacy review, not permission to erase. Do not modify managed Auth tables.
create function overback_private.account_erasure_preflight(p_actor uuid,p_request uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
declare target uuid;actor uuid:=auth.uid();
begin
 if actor is null or actor is distinct from p_actor or coalesce(auth.jwt()->>'is_anonymous','false')<>'false' or not exists(
  select 1 from public.staff_memberships m join auth.users u on u.id=m.user_id join auth.sessions s on s.user_id=u.id
  where m.user_id=actor and m.active and m.role='owner' and u.email_confirmed_at is not null and not u.is_anonymous and (u.banned_until is null or u.banned_until<=now()) and s.id::text=auth.jwt()->>'session_id' and (s.not_after is null or s.not_after>now())
 ) then raise exception 'privacy_review_access' using errcode='42501';end if;
 select d.user_id into target from overback_private.account_deletion_requests d where d.id=p_request and d.state='reviewing';
 if not found then raise exception 'privacy_review_unavailable' using errcode='22023';end if;
 return jsonb_build_object(
 'request_id',p_request,'review_only',true,
 'orders',exists(select 1 from public.customer_orders where customer_id=target),
 'holds',exists(select 1 from overback_private.checkout_holds where user_id=target),
 'coupon_history',exists(select 1 from overback_private.coupon_checkout_holds where customer_id=target) or exists(select 1 from overback_private.coupon_order_redemptions where customer_id=target),
 'exchange_history',exists(select 1 from overback_private.customer_exchanges where customer_id=target),
 'reviews',exists(select 1 from overback_private.product_reviews where customer_id=target),
 'support',exists(select 1 from overback_private.support_tickets where customer_id=target) or exists(select 1 from overback_private.support_messages where actor_id=target),
 'staff_history',exists(select 1 from public.staff_memberships where user_id=target) or exists(select 1 from overback_private.staff_applications where user_id=target)
 or exists(select 1 from overback_private.coupon_live_approvals where approved_by=target) or exists(select 1 from overback_private.exchange_replacements where linked_by=target)
 or exists(select 1 from overback_private.product_review_decisions where actor_id=target) or exists(select 1 from overback_private.store_page_publication_events where actor_id=target)
 or exists(select 1 from overback_private.store_page_revisions where author_id=target),
 'profile',exists(select 1 from public.customer_profiles where user_id=target),
 'addresses',exists(select 1 from public.customer_addresses where user_id=target) or exists(select 1 from overback_private.customer_address_defaults where user_id=target),
 'shopping',exists(select 1 from overback_private.customer_shopping_state where user_id=target),
 'notifications',exists(select 1 from overback_private.customer_notification_reads where customer_id=target),
 'referrals',exists(select 1 from overback_private.referral_claims where referred_id=target) or exists(select 1 from overback_private.referral_codes where user_id=target),
 'sessions',exists(select 1 from auth.sessions where user_id=target)
 );
end $fn$;
revoke all on function overback_private.account_erasure_preflight(uuid,uuid) from public,anon,authenticated;
grant execute on function overback_private.account_erasure_preflight(uuid,uuid) to authenticated;
create function public.overback_account_erasure_preflight(p_actor uuid,p_request uuid)
returns jsonb language sql stable security invoker set search_path='' as $fn$ select overback_private.account_erasure_preflight(p_actor,p_request) $fn$;
revoke all on function public.overback_account_erasure_preflight(uuid,uuid) from public,anon,authenticated;
grant execute on function public.overback_account_erasure_preflight(uuid,uuid) to authenticated;
