reset role;
savepoint qa_discounted_pricing;
do $test$ declare c uuid;free_delivery uuid;full_discount uuid;q jsonb;s jsonb;r jsonb;v uuid:='34050000-0000-4000-8000-000000000030';w uuid:='34050000-0000-4000-8000-000000000031';n numeric; i int; j int; t timestamptz:=now();
begin
 insert into public.promotion_campaigns(title,code,kind,amount,starts_at,ends_at) values('QA net pricing','QANET','fixed_yer',1,t-interval '1 day',t+interval '1 day') returning id into c;
 insert into public.promotion_campaigns(title,code,kind,amount,starts_at,ends_at) values('QA free delivery','QANETFREE','free_delivery',0,t-interval '1 day',t+interval '1 day') returning id into free_delivery;
 insert into public.promotion_campaigns(title,code,kind,amount,starts_at,ends_at) values('QA full','QANETFULL','percentage',100,t-interval '1 day',t+interval '1 day') returning id into full_discount;
 q:=jsonb_build_object('reserved',false,'region_id','34050000-0000-4000-8000-000000000001','currency','YER','rate_id',null,'yer_per_unit','1','products_yer','30','delivery_yer','5','total_yer','35','products_display','30','delivery_display','5','total_display','35','lines',jsonb_build_array(jsonb_build_object('variant_id',v,'quantity',3,'unit_yer','10','unit_display','10')));
 s:=overback_private.discounted_order_pricing(c,q,'QANET',t);
 if s->>'total_display_minor' is distinct from '34' or s->'lines'->0->>'net_yer' is distinct from '29' or (s->>'accounting_total_yer')::numeric is distinct from 34::numeric then raise exception 'net order pricing mismatch';end if;
 r:=overback_private.discounted_refund_pricing(s,jsonb_build_array(jsonb_build_object('variant_id',v,'quantity',1)),false);
 if r->>'refund_display_minor' is distinct from '9' or (r->>'refund_accounting_yer')::numeric is distinct from 9::numeric then raise exception 'partial discount refund mismatch';end if;
 r:=overback_private.discounted_refund_pricing(s,jsonb_build_array(jsonb_build_object('variant_id',v,'quantity',3)),true);
 if r->>'refund_display_minor' is distinct from '34' then raise exception 'full discount refund mismatch';end if;
 begin perform overback_private.discounted_refund_pricing(s,jsonb_build_array(jsonb_build_object('variant_id',v,'quantity',4)),false);raise exception 'excess refund accepted';exception when invalid_parameter_value then null;end;
 begin perform overback_private.discounted_refund_pricing(s,jsonb_build_array(jsonb_build_object('variant_id',v,'quantity',1)),true);raise exception 'partial delivery refund accepted';exception when invalid_parameter_value then null;end;
 begin perform overback_private.discounted_refund_pricing(s,jsonb_build_array(jsonb_build_object('variant_id',v,'quantity',1),jsonb_build_object('variant_id',v,'quantity',1)),false);raise exception 'duplicate refund line';exception when invalid_parameter_value then null;end;
 s:=overback_private.discounted_order_pricing(free_delivery,q,'QANETFREE',t);
 if s->>'delivery_display_minor' is distinct from '0' or s->>'total_display_minor' is distinct from '30' then raise exception 'free delivery pricing mismatch';end if;
 begin perform overback_private.discounted_order_pricing(full_discount,q,'QANETFULL',t);raise exception 'free merchandise accepted';exception when invalid_parameter_value then null;end;
 -- Rounding conservation for thousands of deterministic quantity partitions.
 for i in 1..99 loop
  n:=0;
  for j in 0..i-1 loop n:=n+overback_private.discounted_line_slice(i*17+1,i,j,1);end loop;
  if n<>i*17+1 then raise exception 'refund slice conservation failed';end if;
 end loop;
 -- Two products, FX and original settlement denomination distinct from catalogue YER.
 q:=jsonb_build_object('reserved',false,'region_id','34050000-0000-4000-8000-000000000001','currency','SAR','rate_id',gen_random_uuid(),'yer_per_unit','125.12345678','products_yer','40','delivery_yer','5','total_yer','45','products_display','0.32','delivery_display','0.04','total_display','0.36','lines',jsonb_build_array(jsonb_build_object('variant_id',v,'quantity',3,'unit_yer','10','unit_display','0.08'),jsonb_build_object('variant_id',w,'quantity',1,'unit_yer','10','unit_display','0.08')));
 s:=overback_private.discounted_order_pricing(c,q,'QANET',t);
 if s->>'total_display_minor' is distinct from '35' or (s->>'accounting_total_yer')::numeric is distinct from round(0.35*125.12345678,6) then raise exception 'FX order pricing mismatch';end if;
 r:=overback_private.discounted_refund_pricing(s,jsonb_build_array(jsonb_build_object('variant_id',v,'quantity',3),jsonb_build_object('variant_id',w,'quantity',1)),true);
 if r->>'refund_display_minor' is distinct from '35' or (r->>'refund_accounting_yer')::numeric is distinct from (s->>'accounting_total_yer')::numeric then raise exception 'FX full refund mismatch';end if;
end $test$;
set local role authenticated;
do $test$ begin
 begin perform overback_private.discounted_order_pricing(null,null,null,now());raise exception 'private pricing exposed';exception when insufficient_privilege then null;end;
 begin perform overback_private.discounted_refund_pricing(null,null,false);raise exception 'private refund exposed';exception when insufficient_privilege then null;end;
end $test$;
reset role;
rollback to savepoint qa_discounted_pricing;
release savepoint qa_discounted_pricing;
