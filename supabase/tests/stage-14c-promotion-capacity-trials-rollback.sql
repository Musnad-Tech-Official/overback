-- Rollback-only private capacity test with synthetic holds (no allocations or order writes).
do $test$ declare
 u uuid:='38000000-0000-4000-8000-000000000010';v uuid:='38000000-0000-4000-8000-000000000020';
 a uuid; b uuid; h1 uuid; h2 uuid; h3 uuid; h4 uuid; q jsonb; p jsonb; t timestamptz:=clock_timestamp();
begin
 q:=jsonb_build_object('reserved',false,'region_id','34050000-0000-4000-8000-000000000001','currency','YER','yer_per_unit','1','products_yer','100','delivery_yer','10','total_yer','110','products_display','100','delivery_display','10','total_display','110','lines',jsonb_build_array(jsonb_build_object('variant_id','34050000-0000-4000-8000-000000000030','quantity',1,'unit_yer','100','unit_display','100')));
 insert into public.promotion_campaigns(title,code,kind,amount,starts_at,ends_at,max_uses,max_per_customer) values('QA capacity','QACAPACITY','percentage',10,t-interval '1 hour',t+interval '1 hour',2,1) returning id into a;
 insert into public.promotion_campaigns(title,code,kind,amount,starts_at,ends_at) values('QA other','QAOTHER','percentage',10,t-interval '1 hour',t+interval '1 hour') returning id into b;
 insert into overback_private.checkout_holds(user_id,request_id,quote,request_lines,expires_at) values(u,gen_random_uuid(),q,q->'lines',t+interval '15 minutes') returning id into h1;
 insert into overback_private.checkout_holds(user_id,request_id,quote,request_lines,expires_at) values(u,gen_random_uuid(),q,q->'lines',t+interval '15 minutes') returning id into h2;
 insert into overback_private.checkout_holds(user_id,request_id,quote,request_lines,expires_at) values(v,gen_random_uuid(),q,q->'lines',t+interval '15 minutes') returning id into h3;
 insert into overback_private.checkout_holds(user_id,request_id,quote,request_lines,expires_at) values(v,gen_random_uuid(),q,q->'lines',t+interval '15 minutes') returning id into h4;
 p:=overback_private.trial_promotion_capacity(u,h1,a,'QACAPACITY');
 if p->>'net_total_yer'<>'100' or p is distinct from overback_private.trial_promotion_capacity(u,h1,a,'QACAPACITY') then raise exception 'trial idempotency failed';end if;
 begin perform overback_private.trial_promotion_capacity(u,h1,b,'QAOTHER');raise exception 'stacking accepted';exception when invalid_parameter_value then null;end;
 begin perform overback_private.trial_promotion_capacity(v,h1,a,'QACAPACITY');raise exception 'cross customer trial accepted';exception when invalid_parameter_value then null;end;
 begin perform overback_private.trial_promotion_capacity(u,h2,a,'QACAPACITY');raise exception 'per customer limit ignored';exception when invalid_parameter_value then null;end;
 perform overback_private.trial_promotion_capacity(v,h3,a,'QACAPACITY');
 update public.promotion_campaigns set max_per_customer=2 where id=a;
 begin perform overback_private.trial_promotion_capacity(v,h4,a,'QACAPACITY');raise exception 'global limit ignored';exception when invalid_parameter_value then null;end;
 update overback_private.checkout_holds set released_at=clock_timestamp() where id=h1;
 perform overback_private.trial_promotion_capacity(u,h2,a,'QACAPACITY');
 update overback_private.checkout_holds set created_at=t-interval '20 minutes',expires_at=t-interval '1 minute' where id=h2;
 perform overback_private.trial_promotion_capacity(v,h4,a,'QACAPACITY');
 if (select quote from overback_private.checkout_holds where id=h4) is distinct from q then raise exception 'base quote changed';end if;
 delete from overback_private.promotion_capacity_trials where hold_id in (h1,h2,h3,h4);
 delete from overback_private.checkout_holds where id in (h1,h2,h3,h4);
end $test$;
set local role authenticated;
do $test$ begin
 begin perform overback_private.trial_promotion_capacity(null,null,null,null);raise exception 'trial exposed';exception when insufficient_privilege then null;end;
 begin perform count(*) from overback_private.promotion_capacity_trials;raise exception 'capacity table exposed';exception when insufficient_privilege then null;end;
end $test$;
reset role;
