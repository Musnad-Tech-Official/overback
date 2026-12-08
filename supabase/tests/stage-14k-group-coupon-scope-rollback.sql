-- Disposable group allocation regression, after automatic selection migration.
reset role;
set constraints all immediate;
savepoint qa_group_coupon;
set constraints all deferred;
do $$declare id1 uuid:='34050000-0000-4000-8000-000000000030';id2 uuid:='34050000-0000-4000-8000-000000000031';id3 uuid:='34050000-0000-4000-8000-000000000032';g jsonb;c uuid;q jsonb;r jsonb;net jsonb;begin
 g:=jsonb_build_array(jsonb_build_object('variant_id',id1,'quantity',2),jsonb_build_object('variant_id',id2,'quantity',1));
 if not overback_private.valid_promotion_group(g) or not overback_private.valid_promotion_group('[]') or overback_private.valid_promotion_group('[{}]') or overback_private.valid_promotion_group(g||jsonb_build_array(g->0)) or overback_private.valid_promotion_group(jsonb_set(g,'{0,quantity}','0')) then raise exception 'group validation mismatch';end if;
 insert into public.promotion_campaigns(title,code,kind,amount,starts_at,ends_at,group_requirements)
 values('QA group','QAGROUP10','percentage',10,now()-interval '1 day',now()+interval '1 day',g) returning id into c;
 q:=jsonb_build_object('reserved',false,'currency','YER','rate_id',null,'yer_per_unit','1','products_yer','5000','products_display','5000','delivery_yer','500','delivery_display','500','total_yer','5500','total_display','5500','lines',jsonb_build_array(jsonb_build_object('variant_id',id1,'quantity',2,'unit_yer','1000','unit_display','1000'),jsonb_build_object('variant_id',id2,'quantity',1,'unit_yer','1000','unit_display','1000'),jsonb_build_object('variant_id',id3,'quantity',1,'unit_yer','2000','unit_display','2000')));
 r:=overback_private.plan_promotion(c,q,'QAGROUP10',now());
 if (r->>'products_discount_yer')::numeric<>300 or (r->>'net_total_yer')::numeric<>5200 then raise exception 'group total mismatch';end if;
 if not exists(select 1 from jsonb_array_elements(r->'line_discounts') x where x->>'variant_id'=id3::text and (x->>'discount_yer')::numeric=0) then raise exception 'unrelated product discounted';end if;
 net:=overback_private.coupon_net_quote(q,overback_private.discounted_order_pricing(c,q,'QAGROUP10',now()));
 if (net->>'total_yer')::numeric<>5200 then raise exception 'group net quote mismatch';end if;
 -- Same quote shape and monetary totals, but the required variant is missing.
 begin perform overback_private.plan_promotion(c,jsonb_set(q,'{lines,0,variant_id}',to_jsonb('34050000-0000-4000-8000-000000000033'::text)),'QAGROUP10',now());raise exception 'incomplete group accepted';exception when invalid_parameter_value then if sqlerrm<>'promotion_group_unavailable' then raise;end if;end;
 update public.promotion_campaigns set kind='fixed_yer',amount=300 where id=c;
 r:=overback_private.plan_promotion(c,q,'QAGROUP10',now());
 if (r->>'products_discount_yer')::numeric<>300 then raise exception 'group fixed discount mismatch';end if;
 update public.promotion_campaigns set kind='free_delivery',amount=0 where id=c;
 r:=overback_private.plan_promotion(c,q,'QAGROUP10',now());
 if (r->>'products_discount_yer')::numeric<>0 or (r->>'delivery_discount_yer')::numeric<>500 then raise exception 'group free delivery mismatch';end if;
end$$;
rollback to savepoint qa_group_coupon;
release savepoint qa_group_coupon;
set constraints all deferred;
