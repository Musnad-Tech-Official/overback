reset role;
savepoint qa_coupon_preview;
update public.staff_memberships set role='admin',active=true where user_id='34050000-0000-4000-8000-000000000090';
insert into public.promotion_campaigns(title,code,kind,amount,starts_at,ends_at) values('QA preview','QAPREVIEW','percentage',10,now()-interval '1 day',now()+interval '1 day');
select set_config('qa.preview_campaign',(select id::text from public.promotion_campaigns where code='QAPREVIEW'),true);
select set_config('qa.preview_snapshot',(select (to_jsonb(c)-array['preview_enabled','preview_approved_by','preview_approved_at'])::text from public.promotion_campaigns c where code='QAPREVIEW'),true);
select set_config('qa.preview_holds',(select count(*)::text from overback_private.checkout_holds),true);
select set_config('qa.preview_orders',(select count(*)::text from public.customer_orders),true);
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
do $test$ declare a uuid;begin
 select id into strict a from public.customer_addresses where active;
 begin perform public.overback_checkout_coupon_preview(a,'YER','[{"variant_id":"34050000-0000-4000-8000-000000000030","quantity":2}]','QAPREVIEW');raise exception 'draft preview exposed';exception when invalid_parameter_value then null;end;
 begin perform public.overback_set_coupon_preview(current_setting('qa.preview_campaign')::uuid,true,current_setting('qa.preview_snapshot')::jsonb);raise exception 'customer approval';exception when insufficient_privilege then null;end;
end $test$;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $test$ declare c uuid:=current_setting('qa.preview_campaign')::uuid;expected jsonb:=current_setting('qa.preview_snapshot')::jsonb;begin
 begin update public.promotion_campaigns set preview_enabled=true where id=c;raise exception 'direct preview activation';exception when insufficient_privilege then null;end;
 if public.overback_set_coupon_preview(c,true,expected) is distinct from true then raise exception 'preview approval failed';end if;
end $test$;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
do $test$ declare a uuid;q jsonb;r jsonb;lines jsonb:='[{"variant_id":"34050000-0000-4000-8000-000000000030","quantity":2}]';begin
 select id into strict a from public.customer_addresses where active;
 q:=public.overback_checkout_quote(a,'YER',lines);
 r:=public.overback_checkout_coupon_preview(a,'YER',lines,'QAPREVIEW');
 if r->'base_quote' is distinct from q or r->'preview'->>'simulation_only' is distinct from 'true' or (r->'preview'->>'net_total_yer')::numeric is distinct from (q->>'total_yer')::numeric-floor((q->>'products_yer')::numeric/10) then raise exception 'authoritative preview mismatch';end if;
 begin perform public.overback_reserve_checkout(gen_random_uuid(),a,'YER',lines,jsonb_set(q,'{total_yer}',r->'preview'->'net_total_yer'));raise exception 'simulated discount accepted for reservation';exception when invalid_parameter_value then null;end;
 q:=public.overback_checkout_quote(a,'SAR',lines);
 r:=public.overback_checkout_coupon_preview(a,'SAR',lines,'QAPREVIEW');
 if r->'base_quote' is distinct from q or r->'preview'->>'currency' is distinct from 'SAR' or (r->'preview'->>'minor_factor')::int is distinct from 100 then raise exception 'FX preview mismatch';end if;
end $test$;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
update public.promotion_campaigns set amount=20 where code='QAPREVIEW';
do $test$ begin
 if (select preview_enabled from public.promotion_campaigns where code='QAPREVIEW') is distinct from false then raise exception 'edited campaign remained approved';end if;
 begin perform public.overback_set_coupon_preview(current_setting('qa.preview_campaign')::uuid,true,current_setting('qa.preview_snapshot')::jsonb);raise exception 'stale approval accepted';exception when serialization_failure then null;end;
end $test$;
reset role;
do $test$ begin
 if (select count(*) from overback_private.checkout_holds)<>current_setting('qa.preview_holds')::bigint or (select count(*) from public.customer_orders)<>current_setting('qa.preview_orders')::bigint then raise exception 'preview mutated commerce';end if;
end $test$;
set local role anon;
do $test$ begin
 begin perform public.overback_checkout_coupon_preview(null,'YER','[]','QAPREVIEW');raise exception 'anonymous preview';exception when insufficient_privilege then null;end;
end $test$;
reset role;
rollback to savepoint qa_coupon_preview;
release savepoint qa_coupon_preview;
