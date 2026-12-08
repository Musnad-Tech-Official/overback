-- Disposable upgrade-only regression: no live fixture or money.
reset role;
set constraints all immediate;
savepoint qa_auto_coupon;
set constraints all deferred;
insert into public.promotion_campaigns(title,code,kind,amount,starts_at,ends_at,automatic_apply,preview_enabled,preview_approved_by,preview_approved_at,max_uses)
values
 ('QA auto small','QAAUTOSMALL','percentage',5,now()-interval '1 day',now()+interval '1 hour',true,true,'11b40000-0000-4000-8000-000000000090',now(),null),
 ('QA auto best','QAAUTOBEST','percentage',10,now()-interval '1 day',now()+interval '1 hour',true,true,'11b40000-0000-4000-8000-000000000090',now(),1),
 ('QA manual only','QAAUTOMANUAL','percentage',20,now()-interval '1 day',now()+interval '1 hour',false,true,'11b40000-0000-4000-8000-000000000090',now(),null),
 ('QA unapproved','QAAUTOUNAPPROVED','percentage',30,now()-interval '1 day',now()+interval '1 hour',true,true,'11b40000-0000-4000-8000-000000000090',now(),null);
select set_config('request.jwt.claims','{"sub":"11b40000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"11b40000-0000-4000-8000-000000000091"}',true);
set local role authenticated;
do $$declare c record;begin
 for c in select * from public.promotion_campaigns where code in ('QAAUTOSMALL','QAAUTOBEST','QAAUTOMANUAL') loop
 if public.overback_set_coupon_live(c.id,true,to_jsonb(c)) is distinct from true then raise exception 'auto fixture approval failed';end if;
 end loop;
end$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
do $$declare a uuid;r jsonb;ls jsonb:='[{"variant_id":"34050000-0000-4000-8000-000000000030","quantity":1}]';h uuid;begin
 select id into strict a from public.customer_addresses where active;
 r:=public.overback_automatic_coupon_quote(auth.uid(),a,'SAR',ls);
 if r->>'code' is distinct from 'QAAUTOBEST' then raise exception 'best approved opt-in coupon not selected';end if;
 if r->'quote' is distinct from public.overback_live_coupon_quote(auth.uid(),a,'SAR',ls,'QAAUTOBEST') then raise exception 'automatic and manual quote mismatch';end if;
 begin perform public.overback_automatic_coupon_quote('13b00000-0000-4000-8000-000000000020',a,'SAR',ls);raise exception 'foreign actor accepted';exception when insufficient_privilege then null;end;
 h:=(public.overback_reserve_live_coupon(auth.uid(),gen_random_uuid(),a,'SAR',ls,r->'quote'->'base_quote',r->>'code',r->'quote'->'preview')->>'hold_id')::uuid;
 if public.overback_active_checkout_v2(auth.uid())->'quote' is distinct from r->'quote'->'net_quote' then raise exception 'automatic net hold mismatch';end if;
 -- A held coupon consumes capacity; use the actual persisted hold, not a fabricated counter.
 if not public.overback_release_checkout(h) then raise exception 'automatic hold release failed';end if;
 if public.overback_active_checkout_v2(auth.uid()) is not null then raise exception 'released hold remains active';end if;
 if public.overback_automatic_coupon_quote(auth.uid(),a,'SAR',ls)->>'code' is distinct from 'QAAUTOBEST' then raise exception 'released capacity not restored';end if;
end$$;
reset role;
update public.promotion_campaigns set automatic_apply=false where code='QAAUTOBEST';
set local role authenticated;
do $$declare a uuid;r jsonb;ls jsonb:='[{"variant_id":"34050000-0000-4000-8000-000000000030","quantity":1}]';begin
 select id into strict a from public.customer_addresses where active;
 r:=public.overback_automatic_coupon_quote(auth.uid(),a,'SAR',ls);
 if r->>'code' is distinct from 'QAAUTOSMALL' then raise exception 'withdrawn automatic offer selected';end if;
end$$;
reset role;
update public.promotion_campaigns set automatic_apply=false where code='QAAUTOSMALL';
set local role authenticated;
do $$declare a uuid;ls jsonb:='[{"variant_id":"34050000-0000-4000-8000-000000000030","quantity":1}]';begin
 select id into strict a from public.customer_addresses where active;
 if public.overback_automatic_coupon_quote(auth.uid(),a,'SAR',ls) is not null then raise exception 'manual-only or unapproved coupon selected';end if;
 if public.overback_live_coupon_quote(auth.uid(),a,'SAR',ls,'QAAUTOMANUAL')->'net_quote' is null then raise exception 'explicit coupon no longer works';end if;
end$$;
reset role;
rollback to savepoint qa_auto_coupon;
release savepoint qa_auto_coupon;
set constraints all deferred;
