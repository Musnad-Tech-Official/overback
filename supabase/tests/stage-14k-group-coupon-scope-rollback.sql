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

-- Full two-variant group coupon transfer and return with active accounting, entirely rolled back.
reset role;
set constraints all immediate;
savepoint qa_group_transfer_lifecycle;
set constraints all deferred;
-- Use a distinct, active variant of the existing public product. Receive stock through
-- the inventory RPC and its registered supplier, not fabricated balance or ledger rows.
insert into public.catalog_variants(id,product_id,sku,name_ar,active)
values('34050000-0000-4000-8000-000000000034','34050000-0000-4000-8000-000000000020','QA-GROUP-034','QA group second variant',true);
insert into public.catalog_prices(variant_id,region_id,price_yer,active)
values('34050000-0000-4000-8000-000000000034','34050000-0000-4000-8000-000000000001',5000,true);
update public.staff_memberships set role='inventory' where user_id='34050000-0000-4000-8000-000000000090';
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
set local role authenticated;
do $$begin
 perform public.overback_post_inventory('receive',gen_random_uuid(),jsonb_build_object('supplier_id',current_setting('qa.cutover_supplier')::uuid,'supplier_reference','QA-GROUP-RECEIPT','lines',jsonb_build_array(jsonb_build_object('variant_id','34050000-0000-4000-8000-000000000034','lot_code','QA-GROUP','quantity','4','unit_cost_yer','120'))));
end$$;
reset role;
set constraints all immediate;
set constraints all deferred;
create temp table qa_group_inventory_baseline on commit drop as select variant_id,quantity,stock_value_yer from public.inventory_balances where variant_id in ('34050000-0000-4000-8000-000000000030','34050000-0000-4000-8000-000000000034');
do $$begin if (select count(*) from qa_group_inventory_baseline)<>2 then raise exception 'missing group stock';end if;end$$;
insert into public.promotion_campaigns(title,code,kind,amount,starts_at,ends_at,max_uses,max_per_customer,preview_enabled,preview_approved_by,preview_approved_at,automatic_apply,group_requirements)
values('QA live group coupon','QAGROUPLIVE','percentage',10,now()-interval '1 day',now()+interval '1 hour',1,1,true,'11b40000-0000-4000-8000-000000000090',now(),true,'[{"variant_id":"34050000-0000-4000-8000-000000000030","quantity":1},{"variant_id":"34050000-0000-4000-8000-000000000034","quantity":1}]');
select set_config('qa.group_live_campaign',(select id::text from public.promotion_campaigns where code='QAGROUPLIVE'),true);
select set_config('qa.group_live_campaign_snapshot',(select to_jsonb(c)::text from public.promotion_campaigns c where code='QAGROUPLIVE'),true);
create temp table qa_group_transfer_baseline on commit drop as
select b.quantity,b.stock_value_yer,a.original_balance,a.balance_yer
from public.inventory_balances b cross join overback_private.finance_account_balance('12e40000-0000-4000-8000-000000000010') a
where b.variant_id='34050000-0000-4000-8000-000000000030';
do $$begin if (select count(*) from qa_group_transfer_baseline)<>1 then raise exception 'missing coupon transfer baseline';end if;end$$;
select set_config('request.jwt.claims','{"sub":"11b40000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"11b40000-0000-4000-8000-000000000091"}',true);
set local role authenticated;
do $test$ begin
 if public.overback_set_coupon_live(current_setting('qa.group_live_campaign')::uuid,true,current_setting('qa.group_live_campaign_snapshot')::jsonb) is distinct from true then raise exception 'live approval failed';end if;
end $test$;
insert into storage.objects(bucket_id,name) values('catalog-media','payment-logos/14f10000-0000-4000-8000-000000000034.webp');
update public.payment_destinations set logo_path='payment-logos/14f10000-0000-4000-8000-000000000034.webp' where id='12e40000-0000-4000-8000-000000000011';
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
do $$declare a uuid;q jsonb;r jsonb;h uuid;o uuid;req uuid:=gen_random_uuid();d uuid:='12e40000-0000-4000-8000-000000000011';ls jsonb:='[{"variant_id":"34050000-0000-4000-8000-000000000030","quantity":1},{"variant_id":"34050000-0000-4000-8000-000000000034","quantity":1}]';begin
 if public.overback_customer_checkout_ready() is distinct from true then raise exception 'coupon transfer checkout blocked';end if;
 select id into strict a from public.customer_addresses where active;
 q:=public.overback_checkout_quote(a,'SAR',ls);
 if (q->>'total_display')::numeric<>144 then raise exception 'coupon transfer quote mismatch';end if;
 r:=public.overback_live_coupon_quote(auth.uid(),a,'SAR',ls,'QAGROUPLIVE');
 if public.overback_automatic_coupon_quote(auth.uid(),a,'SAR',ls)->>'code' is distinct from 'QAGROUPLIVE' then raise exception 'eligible group not selected automatically';end if;
 if public.overback_automatic_coupon_quote(auth.uid(),a,'SAR',jsonb_build_array(ls->0)) is not null then raise exception 'incomplete group selected automatically';end if;
 begin perform public.overback_live_coupon_quote(auth.uid(),a,'SAR',jsonb_build_array(ls->0),'QAGROUPLIVE');raise exception 'incomplete group quoted';exception when invalid_parameter_value then if sqlerrm<>'promotion_group_unavailable' then raise;end if;end;
 if r->'base_quote' is distinct from q or (r->'net_quote'->>'total_display')::numeric<>130 then raise exception 'live coupon quote mismatch';end if;
 h:=(public.overback_reserve_live_coupon(auth.uid(),req,a,'SAR',ls,q,'QAGROUPLIVE',r->'preview')->>'hold_id')::uuid;
 if public.overback_active_checkout_v2(auth.uid())->'quote' is distinct from r->'net_quote' then raise exception 'active net quote mismatch';end if;
 begin perform public.overback_place_transfer_order(h,d);raise exception 'legacy gross conversion accepted';exception when invalid_parameter_value then null;end;
 begin perform public.overback_place_live_coupon_order(auth.uid(),h,d,q);raise exception 'gross consent accepted';exception when invalid_parameter_value then null;end;
 o:=public.overback_place_live_coupon_order(auth.uid(),h,d,r->'net_quote');
 if public.overback_place_live_coupon_order(auth.uid(),h,d,r->'net_quote') is distinct from o then raise exception 'coupon transfer conversion replay';end if;
 if not exists(select 1 from public.order_transfers where order_id=o and expected_amount=130 and destination_snapshot->>'logo_path'='payment-logos/14f10000-0000-4000-8000-000000000034.webp' and status='awaiting_proof') then raise exception 'coupon transfer snapshot mismatch';end if;
 begin perform public.overback_submit_transfer(o,'QA-GROUP-FULL');raise exception 'missing screenshot accepted';exception when invalid_parameter_value then if sqlerrm<>'receipt_missing' then raise;end if;end;
 -- Local storage metadata fixture exercises policy; it is not a physical image upload.
 insert into storage.objects(bucket_id,name) values('payment-receipts',o::text||'/receipt');
 if not public.overback_receipt_present(o) then raise exception 'online receipt presence';end if;
 if public.overback_submit_transfer(o,'QA-GROUP-FULL')<>'submitted' or public.overback_submit_transfer(o,'QA-GROUP-FULL')<>'submitted' then raise exception 'online receipt replay';end if;
 perform set_config('qa.group_transfer_order',o::text,true);
end$$;
reset role;
do $$begin
 if exists(select 1 from overback_private.ledger_journals where source_id=current_setting('qa.group_transfer_order')::uuid) then raise exception 'receipt submission posted funds';end if;
end$$;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"13b00000-0000-4000-8000-000000000020","role":"authenticated","is_anonymous":false,"session_id":"13b00000-0000-4000-8000-000000000021"}',true);
do $$declare o uuid:=current_setting('qa.group_transfer_order')::uuid;begin
 if exists(select 1 from public.order_transfers where order_id=o) or exists(select 1 from storage.objects where bucket_id='payment-receipts' and name=o::text||'/receipt') then raise exception 'foreign coupon transfer exposed';end if;
 begin perform public.overback_place_live_coupon_order(auth.uid(),(select hold_id from public.customer_orders where id=o),null,'{}');raise exception 'foreign coupon conversion';exception when insufficient_privilege then null;end;
 begin perform public.overback_receipt_present(o);raise exception 'foreign receipt query accepted';exception when insufficient_privilege then null;end;
end$$;
reset role;
update public.staff_memberships set role='accountant' where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $$declare o uuid:=current_setting('qa.group_transfer_order')::uuid;begin
 begin perform public.overback_review_transfer(o,'verify','QA-GROUP-FULL','129','QA wrong amount');raise exception 'wrong verification accepted';exception when invalid_parameter_value then null;end;
 if public.overback_review_transfer(o,'verify','QA-GROUP-FULL','130','QA verified funds')<>'verified' or public.overback_review_transfer(o,'verify','QA-GROUP-FULL','130','QA verified funds')<>'verified' then raise exception 'online verification replay';end if;
end$$;
set constraints all immediate;
reset role;
do $$begin
 if (select count(*) from overback_private.ledger_journals where source_id=current_setting('qa.group_transfer_order')::uuid and source_type='verified_transfer')<>1 then raise exception 'online verification journal count';end if;
end$$;
set constraints all deferred;
update public.staff_memberships set role='sales' where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
do $$declare o uuid:=current_setting('qa.group_transfer_order')::uuid;c uuid:='12e30000-0000-4000-8000-000000000020';begin
 if public.overback_change_order(o,'confirm')<>'confirmed' or public.overback_prepare_order(o,'prepare',null)<>'preparing' or public.overback_prepare_order(o,'assign',c)<>'preparing' or public.overback_prepare_order(o,'ready',null)<>'ready_for_dispatch' then raise exception 'coupon prepaid preparation';end if;
end$$;
reset role;
update public.staff_memberships set role='inventory' where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
do $$begin if public.overback_dispatch_order(current_setting('qa.group_transfer_order')::uuid)<>'out_for_delivery' then raise exception 'coupon prepaid dispatch';end if;end$$;
set constraints all immediate;
reset role;
set constraints all deferred;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"12e30000-0000-4000-8000-000000000020","role":"authenticated","is_anonymous":false,"session_id":"12e30000-0000-4000-8000-000000000021"}',true);
do $$declare o uuid:=current_setting('qa.group_transfer_order')::uuid;begin
 begin perform public.overback_record_delivery(o,'delivered','130','QA extra cash');raise exception 'prepaid double collection';exception when invalid_parameter_value then if sqlerrm<>'collection_mismatch' then raise;end if;end;
 if public.overback_record_delivery(o,'delivered','0','QA coupon prepaid delivered')<>'delivered' then raise exception 'coupon prepaid delivery';end if;
end$$;
set constraints all immediate;
reset role;
set constraints all deferred;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
do $$declare o uuid:=current_setting('qa.group_transfer_order')::uuid;k uuid;s jsonb;begin
 s:=public.overback_my_return_summaries(array[o]);
 if jsonb_array_length(s)<>1 or s->0->>'eligible'<>'true' or (s->0->>'refund_amount')::numeric<>126 then raise exception 'coupon prepaid refund quote';end if;
 k:=public.overback_request_my_return(o,'QA coupon prepaid return');
 if public.overback_request_my_return(o,'QA coupon prepaid return') is distinct from k then raise exception 'coupon prepaid return replay';end if;
 perform set_config('qa.group_transfer_return',k::text,true);
end$$;
reset role;
update public.staff_memberships set role='sales' where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $$begin if public.overback_review_customer_return(current_setting('qa.group_transfer_return')::uuid,true,'QA approved')<>'approved' then raise exception 'coupon prepaid return review';end if;end$$;
reset role;
update public.staff_memberships set role='inventory' where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
do $$begin if public.overback_inspect_customer_return(current_setting('qa.group_transfer_return')::uuid,true,'QA resellable')<>'received' then raise exception 'coupon prepaid restock';end if;end$$;
set constraints all immediate;
reset role;
set constraints all deferred;
update public.staff_memberships set role='accountant' where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
do $$declare k uuid:=current_setting('qa.group_transfer_return')::uuid;a uuid:='12e40000-0000-4000-8000-000000000010';begin
 begin perform public.overback_refund_customer_return(k,current_setting('qa.manual_lifecycle_drawer')::uuid,'QA-GROUP-WRONG','QA wrong account');raise exception 'wrong refund account';exception when invalid_parameter_value then if sqlerrm<>'return_original_account_required' then raise;end if;end;
 if public.overback_refund_customer_return(k,a,'QA-GROUP-REFUND','QA actual payout')<>'refunded' or public.overback_refund_customer_return(k,a,'QA-GROUP-REFUND','QA actual payout')<>'refunded' then raise exception 'coupon prepaid refund replay';end if;
end$$;
set constraints all immediate;
reset role;
do $$declare o uuid:=current_setting('qa.group_transfer_order')::uuid;k uuid:=current_setting('qa.group_transfer_return')::uuid;b record;begin
 select * into strict b from qa_group_transfer_baseline;
 if not exists(select 1 from overback_private.finance_account_balance('12e40000-0000-4000-8000-000000000010') a where a.original_balance=b.original_balance+4 and a.balance_yer=b.balance_yer+500) then raise exception 'coupon prepaid net wallet mismatch';end if;
 if exists(select 1 from qa_group_inventory_baseline s left join public.inventory_balances i using(variant_id) where i.quantity is distinct from s.quantity or i.stock_value_yer is distinct from s.stock_value_yer) then raise exception 'group prepaid returned inventory mismatch';end if;
 if exists(select 1 from overback_private.courier_collections where order_id=o) or (select count(*) from overback_private.ledger_journals where source_id in(o,k))<>5 then raise exception 'coupon prepaid journal/custody mismatch';end if;
 if (select coalesce(sum(l.debit_yer-l.credit_yer),0) from overback_private.ledger_journals j join overback_private.ledger_lines l on j.id=l.journal_id where j.source_id in(o,k) and l.account_code in('2200','2210','1210','1120'))<>0 then raise exception 'coupon prepaid unsettled control balance';end if;
 if (select sum(stock_value_yer) from public.inventory_balances) is distinct from (select sum(debit_yer-credit_yer) from overback_private.ledger_lines where account_code='1200') then raise exception 'coupon prepaid inventory control mismatch';end if;
end$$;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
do $$begin
 if not exists(select 1 from jsonb_array_elements(public.overback_my_return_summaries(array[current_setting('qa.group_transfer_order')::uuid])) x where x->>'status'='refunded' and (x->>'refund_amount')::numeric=126) then raise exception 'coupon prepaid customer refund tracking';end if;
end$$;
reset role;
rollback to savepoint qa_group_transfer_lifecycle;
release savepoint qa_group_transfer_lifecycle;
set constraints all deferred;
\echo 'Full group coupon transfer and return lifecycle checked in isolated savepoint'
