-- Local rollback only. Synthetic simulation fixtures; no actual order discounts.
do $test$ declare
 a uuid; b uuid; f uuid; q jsonb; p jsonb; x jsonb;
 w jsonb:='[{"id":"11111111-1111-4111-8111-111111111111","weight":"1"},{"id":"22222222-2222-4222-8222-222222222222","weight":"1"},{"id":"33333333-3333-4333-8333-333333333333","weight":"1"}]';
begin
 x:=overback_private.allocate_promotion_minor(w,2);
 if x->0->>'discount'<>'1' or x->1->>'discount'<>'1' or x->2->>'discount'<>'0' then raise exception 'remainder split mismatch %',x;end if;
 if x is distinct from overback_private.allocate_promotion_minor(jsonb_build_array(w->2,w->0,w->1),2) then raise exception 'allocation unstable';end if;
 begin perform overback_private.allocate_promotion_minor(w,4);raise exception 'excess discount accepted';exception when invalid_parameter_value then null;end;
 begin perform overback_private.allocate_promotion_minor(jsonb_build_array(w->0,w->0),1);raise exception 'duplicate allocation accepted';exception when invalid_parameter_value then null;end;
 insert into public.promotion_campaigns(title,code,kind,amount,minimum_yer,starts_at,ends_at) values('QA B allocation','QAALLOC','fixed_yer',2,3,now()-interval '1 day',now()+interval '1 day') returning id into a;
 insert into public.promotion_campaigns(title,kind,amount,starts_at,ends_at) values('QA B free','free_delivery',0,now()-interval '1 day',now()+interval '1 day') returning id into b;
 insert into public.promotion_campaigns(title,kind,amount,starts_at,ends_at) values('QA B full','percentage',100,now()-interval '1 day',now()+interval '1 day') returning id into f;
 q:=jsonb_build_object('reserved',false,'region_id','34050000-0000-4000-8000-000000000001','currency','SAR','yer_per_unit','125','products_yer','3','delivery_yer','500','total_yer','503','products_display','0.03','delivery_display','4.00','total_display','4.03','lines',jsonb_build_array(
 jsonb_build_object('variant_id',w->0->>'id','quantity',1,'unit_yer','1','unit_display','0.01'),
 jsonb_build_object('variant_id',w->1->>'id','quantity',1,'unit_yer','1','unit_display','0.01'),
 jsonb_build_object('variant_id',w->2->>'id','quantity',1,'unit_yer','1','unit_display','0.01')));
 p:=overback_private.plan_promotion(a,q,'QAALLOC',now());
 if p->>'simulation_only'<>'true' or (p->>'net_total_yer')::numeric<>501 or (p->>'net_total_display_minor')::numeric<>401 or (select sum((v->>'discount_yer')::numeric) from jsonb_array_elements(p->'line_discounts') v)<>2 or (select sum((v->>'discount_display_minor')::numeric) from jsonb_array_elements(p->'line_discounts') v)<>2 then raise exception 'plan mismatch %',p;end if;
 p:=overback_private.plan_promotion(b,q,null,now());if (p->>'net_total_yer')::numeric<>3 or (p->>'net_total_display_minor')::numeric<>3 then raise exception 'delivery discount mismatch';end if;
 p:=overback_private.plan_promotion(f,q,null,now());if (p->>'net_total_yer')::numeric<>500 or (p->>'net_total_display_minor')::numeric<>400 then raise exception 'full discount mismatch';end if;
 begin perform overback_private.plan_promotion(a,q,'OTHER',now());raise exception 'wrong code accepted';exception when invalid_parameter_value then null;end;
 begin perform overback_private.plan_promotion(a,q,'QAALLOC',now()+interval '2 days');raise exception 'expired accepted';exception when invalid_parameter_value then null;end;
 begin perform overback_private.plan_promotion(a,jsonb_set(q,'{products_yer}','"1"'),'QAALLOC',now());raise exception 'tampered quote accepted';exception when invalid_parameter_value then null;end;
 update public.promotion_campaigns set archived=true where id=a;
 begin perform overback_private.plan_promotion(a,q,'QAALLOC',now());raise exception 'archived accepted';exception when invalid_parameter_value then null;end;
end $test$;
set local role authenticated;
do $test$ begin
 begin perform overback_private.plan_promotion(null,null,null,now());raise exception 'private planner exposed';exception when insufficient_privilege then null;end;
 begin perform overback_private.allocate_promotion_minor('[]',0);raise exception 'private allocation exposed';exception when insufficient_privilege then null;end;
end $test$;
reset role;
