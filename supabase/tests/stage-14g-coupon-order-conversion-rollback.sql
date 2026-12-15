reset role;
set constraints all immediate;
savepoint qa_coupon_conversion;
set constraints all deferred;
insert into public.promotion_campaigns(title,code,kind,amount,starts_at,ends_at,max_uses,max_per_customer,preview_enabled,preview_approved_by,preview_approved_at)
values('QA converted coupon','QACONVERT','percentage',10,now()-interval '1 day',now()+interval '1 hour',1,1,true,'11b40000-0000-4000-8000-000000000090',now());
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
do $$declare a uuid;q jsonb;p jsonb;r jsonb;h uuid;o uuid;ls jsonb:='[{"variant_id":"34050000-0000-4000-8000-000000000030","quantity":1}]';begin
 select id into strict a from public.customer_addresses where user_id=auth.uid() and active;
 q:=overback_private.checkout_quote(a,'SAR',ls);p:=overback_private.checkout_coupon_preview(a,'SAR',ls,'QACONVERT')->'preview';
 r:=overback_private.reserve_coupon_checkout(gen_random_uuid(),a,'SAR',ls,q,'QACONVERT',p);h:=(r->>'hold_id')::uuid;
 begin perform overback_private.place_order(h,null);raise exception 'legacy gross coupon order accepted';exception when invalid_parameter_value then if sqlerrm<>'coupon_order_conversion_not_ready' then raise;end if;end;
 o:=overback_private.place_coupon_order(h,null);
 if overback_private.place_coupon_order(h,null) is distinct from o then raise exception 'coupon conversion replay';end if;
 if not exists(select 1 from public.customer_orders where id=o and total_display=(p->>'net_total_display_minor')::numeric/100 and total_yer=(p->>'net_total_yer')::numeric) then raise exception 'coupon net order mismatch';end if;
 if (select count(*) from overback_private.coupon_order_redemptions where order_id=o and base_quote=q)<>1 then raise exception 'coupon redemption missing';end if;
 begin perform overback_private.place_coupon_order(h,'12e40000-0000-4000-8000-000000000011');raise exception 'coupon payment conflict';exception when invalid_parameter_value then null;end;
 perform set_config('qa.converted_coupon_order',o::text,true);
 perform set_config('qa.converted_coupon_address',a::text,true);
end$$;
set constraints all immediate;
set constraints all deferred;
set local role authenticated;
do $$declare o uuid:=current_setting('qa.converted_coupon_order')::uuid;begin
 begin perform overback_private.place_coupon_order(null,null);raise exception 'private coupon conversion exposed';exception when insufficient_privilege then null;end;
 begin perform count(*) from overback_private.coupon_order_redemptions;raise exception 'private redemption exposed';exception when insufficient_privilege then null;end;
 if public.overback_change_order(o,'cancel')<>'cancelled' then raise exception 'coupon cancellation failed';end if;
end$$;
reset role;
do $$declare a uuid:=current_setting('qa.converted_coupon_address')::uuid;q jsonb;p jsonb;ls jsonb:='[{"variant_id":"34050000-0000-4000-8000-000000000030","quantity":1}]';begin
 q:=overback_private.checkout_quote(a,'SAR',ls);p:=overback_private.checkout_coupon_preview(a,'SAR',ls,'QACONVERT')->'preview';
 begin perform overback_private.reserve_coupon_checkout(gen_random_uuid(),a,'SAR',ls,q,'QACONVERT',p);raise exception 'converted coupon reused after cancellation';exception when invalid_parameter_value then if sqlerrm<>'coupon_capacity_exhausted' then raise;end if;end;
end$$;
set constraints all immediate;
rollback to savepoint qa_coupon_conversion;
release savepoint qa_coupon_conversion;
set constraints all deferred;
