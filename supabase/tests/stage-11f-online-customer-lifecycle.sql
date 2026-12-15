-- Disposable local transaction only. Reuse exact installed stage-11 bundle and clean cutover.
-- Roll back the entire journey to a savepoint to preserve the POS/returns fixtures that follow.
savepoint qa_online_lifecycle;
reset role;
set constraints all deferred;
insert into auth.users(id,email,email_confirmed_at,is_anonymous) values('11f10000-0000-4000-8000-000000000020','online-courier-qa@example.invalid',now(),false);
insert into auth.sessions(id,user_id) values('11f10000-0000-4000-8000-000000000021','11f10000-0000-4000-8000-000000000020');
insert into public.staff_memberships(user_id,role,active) values('11f10000-0000-4000-8000-000000000020','courier',true);
create temporary table qa_online_baseline on commit drop as
select i.quantity,i.stock_value_yer,a.id drawer,b.original_balance,b.balance_yer
from public.inventory_balances i cross join overback_private.finance_subaccounts a
cross join lateral overback_private.finance_account_balance(a.id) b
where i.variant_id='34050000-0000-4000-8000-000000000030' and a.identity_key='qa-cutover-sar';
do $$begin if (select count(*) from qa_online_baseline)<>1 then raise exception 'online baseline missing';end if;end$$;
select set_config('qa.online_failed',(select id::text from public.customer_orders where customer_id='38000000-0000-4000-8000-000000000010' and currency_code='YER' and status='pending_confirmation'),true);
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
do $$declare addr uuid;q jsonb;r jsonb;o uuid;req uuid:=gen_random_uuid();lines jsonb:='[{"variant_id":"34050000-0000-4000-8000-000000000030","quantity":1}]';begin
 if public.overback_customer_checkout_ready() is distinct from true then raise exception 'checkout not ready after cutover';end if;
 select id into strict addr from public.customer_addresses where active;
 q:=public.overback_checkout_quote(addr,'SAR',lines);
 if (q->>'total_display')::numeric<>104 or (q->>'total_yer')::numeric<>13000 then raise exception 'online quote mismatch';end if;
 r:=public.overback_reserve_checkout(req,addr,'SAR',lines,q);
 if r is distinct from public.overback_reserve_checkout(req,addr,'SAR',lines,q) or r is distinct from public.overback_active_checkout() then raise exception 'online hold replay mismatch';end if;
 o:=public.overback_place_cod_order((r->>'hold_id')::uuid);
 if o is distinct from public.overback_place_cod_order((r->>'hold_id')::uuid) or public.overback_active_checkout() is not null then raise exception 'online order replay mismatch';end if;
 if not exists(select 1 from public.customer_orders where id=o and status='pending_confirmation' and total_display=104) then raise exception 'customer order not visible';end if;
 perform set_config('qa.online_good',o::text,true);
 begin perform public.overback_change_order(o,'confirm');raise exception 'customer confirmed own order';exception when insufficient_privilege then null;end;
end$$;
set constraints all immediate;
reset role;
do $$begin
 if (select quantity from public.inventory_balances where variant_id='34050000-0000-4000-8000-000000000030') is distinct from (select quantity from qa_online_baseline) or exists(select 1 from overback_private.ledger_journals where source_id in (current_setting('qa.online_good')::uuid,current_setting('qa.online_failed')::uuid)) then raise exception 'order placement moved physical stock or ledger';end if;
end$$;
update public.staff_memberships set role='sales' where user_id='34050000-0000-4000-8000-000000000090';
set constraints all deferred;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $$declare o uuid;begin
 foreach o in array array[current_setting('qa.online_good')::uuid,current_setting('qa.online_failed')::uuid] loop
 if public.overback_change_order(o,'confirm')<>'confirmed' or public.overback_prepare_order(o,'prepare',null)<>'preparing' or public.overback_prepare_order(o,'assign','11f10000-0000-4000-8000-000000000020')<>'preparing' or public.overback_prepare_order(o,'ready',null)<>'ready_for_dispatch' then raise exception 'online preparation mismatch';end if;
 end loop;
end$$;
set constraints all immediate;
reset role;
update public.staff_memberships set role='inventory' where user_id='34050000-0000-4000-8000-000000000090';
set constraints all deferred;
set local role authenticated;
do $$declare o uuid;begin
 foreach o in array array[current_setting('qa.online_good')::uuid,current_setting('qa.online_failed')::uuid] loop
 if public.overback_dispatch_order(o)<>'out_for_delivery' or public.overback_dispatch_order(o)<>'out_for_delivery' then raise exception 'online dispatch replay mismatch';end if;
 end loop;
end$$;
set constraints all immediate;
reset role;
do $$begin
 if (select quantity from public.inventory_balances where variant_id='34050000-0000-4000-8000-000000000030') is distinct from (select quantity-2 from qa_online_baseline) then raise exception 'online dispatch stock mismatch';end if;
 if exists(select 1 from overback_private.ledger_journals where source_type='order_delivery') then raise exception 'premature revenue';end if;
end$$;
set constraints all deferred;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"11f10000-0000-4000-8000-000000000020","role":"authenticated","is_anonymous":false,"session_id":"11f10000-0000-4000-8000-000000000021"}',true);
do $$declare good uuid:=current_setting('qa.online_good')::uuid;bad uuid:=current_setting('qa.online_failed')::uuid;amt text;begin
 select q->>'due_at_delivery' into strict amt from jsonb_array_elements(public.overback_courier_queue(0)) q where q->>'order_id'=good::text;
 if amt::numeric<>104 then raise exception 'online delivery amount mismatch';end if;
 if public.overback_courier_workspace_summary()->>'tasks'<>'2' or jsonb_array_length(public.overback_courier_workspace_queue('tasks',0))<>2 or jsonb_array_length(public.overback_courier_workspace_queue('history',0))<>0 or jsonb_array_length(public.overback_courier_workspace_queue('tasks',1))<>0 then raise exception 'courier active summary mismatch';end if;
 begin perform public.overback_courier_workspace_queue('invalid',0);raise exception 'invalid view accepted';exception when invalid_parameter_value then null;end;
 begin perform public.overback_record_delivery(good,'delivered','0','QA incorrect payment');raise exception 'wrong COD accepted';exception when invalid_parameter_value then if sqlerrm<>'collection_mismatch' then raise;end if;end;
 if public.overback_record_delivery(good,'delivered',amt,'QA actual collection')<>'delivered' or public.overback_record_delivery(good,'delivered',amt,'QA actual collection')<>'delivered' then raise exception 'online delivery replay mismatch';end if;
 if public.overback_record_delivery(bad,'delivery_failed','0','QA unavailable')<>'delivery_failed' then raise exception 'online failed delivery mismatch';end if;
 if public.overback_courier_workspace_summary()->>'tasks'<>'0' or public.overback_courier_workspace_summary()->>'delivered'<>'1' or (public.overback_courier_workspace_summary()->'custody'->0->>'amount')::numeric<>104 or jsonb_array_length(public.overback_courier_workspace_queue('cash',0))<>1 then raise exception 'courier custody summary mismatch';end if;
 if exists(select 1 from jsonb_array_elements(public.overback_courier_workspace_queue('history',0)) x where x->>'phone' is not null or x->>'details' is not null or x->>'recipient' is not null) then raise exception 'courier history contact leak';end if;
end$$;
set constraints all immediate;
reset role;
update public.staff_memberships set role='accountant' where user_id='34050000-0000-4000-8000-000000000090';
set constraints all deferred;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $$declare o uuid:=current_setting('qa.online_good')::uuid;a uuid:=current_setting('qa.cutover_sar')::uuid;amt text;begin
 select q->>'amount' into strict amt from jsonb_array_elements(public.overback_collection_queue(false,0)) q where q->>'order_id'=o::text;
 if public.overback_settle_accounted_collection(o,a,amt,'QA exact cash received')<>'settled' or public.overback_settle_accounted_collection(o,a,amt,'QA exact cash received')<>'settled' then raise exception 'online settlement replay mismatch';end if;
end$$;
set constraints all immediate;
reset role;
update public.staff_memberships set role='inventory' where user_id='34050000-0000-4000-8000-000000000090';
set constraints all deferred;
set local role authenticated;
do $$declare o uuid:=current_setting('qa.online_failed')::uuid;begin
 if public.overback_return_dispatched_order(o,'QA physical return')<>'returned_to_warehouse' or public.overback_return_dispatched_order(o,'QA physical return')<>'returned_to_warehouse' then raise exception 'online return replay mismatch';end if;
end$$;
set constraints all immediate;
reset role;
do $$declare good uuid:=current_setting('qa.online_good')::uuid;bad uuid:=current_setting('qa.online_failed')::uuid;b record;c record;cost numeric;begin
 select * into strict b from qa_online_baseline;
 select * into strict c from overback_private.finance_account_balance(b.drawer);
 select sum(cost_yer) into cost from overback_private.order_stock_issue_lines where order_id=good;
 if cost is null or cost<=0 or c.original_balance is distinct from b.original_balance+104 or c.balance_yer is distinct from b.balance_yer+13000 then raise exception 'online cash reconciliation';end if;
 if not exists(select 1 from public.inventory_balances where variant_id='34050000-0000-4000-8000-000000000030' and quantity=b.quantity-1 and stock_value_yer=b.stock_value_yer-cost) then raise exception 'online stock reconciliation';end if;
 if (select count(*) from overback_private.ledger_journals where source_id=good and source_type in ('stock_dispatch','order_delivery','courier_settlement'))<>3 or (select count(*) from overback_private.ledger_journals where source_id=bad and source_type in ('stock_dispatch','stock_return'))<>2 or (select count(*) from overback_private.ledger_journals where source_id in (good,bad))<>5 then raise exception 'online journal replay mismatch';end if;
 if exists(select 1 from overback_private.courier_collections where order_id=bad) or (select coalesce(sum(debit_yer-credit_yer),0) from overback_private.ledger_lines where account_code in ('1120','1210'))<>0 then raise exception 'online custody residual';end if;
 if (select sum(stock_value_yer) from public.inventory_balances) is distinct from (select sum(debit_yer-credit_yer) from overback_private.ledger_lines where account_code='1200') then raise exception 'online inventory control mismatch';end if;
 if (select coalesce(sum(debit_yer-credit_yer),0) from overback_private.ledger_lines)<>0 then raise exception 'online unbalanced ledger';end if;
end$$;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
do $$begin
 begin perform public.overback_courier_workspace_summary();raise exception 'customer summary access';exception when insufficient_privilege then null;end;
 begin perform public.overback_courier_workspace_queue('all',0);raise exception 'customer queue access';exception when insufficient_privilege then null;end;
 if not exists(select 1 from public.customer_orders where id=current_setting('qa.online_good')::uuid and status='delivered') or not exists(select 1 from public.customer_orders where id=current_setting('qa.online_failed')::uuid and status='returned_to_warehouse') then raise exception 'customer final tracking mismatch';end if;
end$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"11f10000-0000-4000-8000-000000000020","role":"authenticated","is_anonymous":false,"session_id":"11f10000-0000-4000-8000-000000000021"}',true);
do $$begin if jsonb_array_length(public.overback_courier_workspace_summary()->'custody')<>0 or jsonb_array_length(public.overback_courier_workspace_queue('cash',0))<>0 then raise exception 'settled custody still visible';end if;end$$;
reset role;
select set_config('qa.review_product',(select product_id::text from public.catalog_variants where id='34050000-0000-4000-8000-000000000030'),true);
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
do $$declare p uuid:=current_setting('qa.review_product')::uuid;o uuid:=current_setting('qa.online_good')::uuid;r uuid;begin
 if not exists(select 1 from jsonb_array_elements(public.overback_my_review_options(o)) x where x->>'product_id'=p::text and x->>'status' is null) then raise exception 'missing review option';end if;
 r:=public.overback_submit_product_review(o,p,4,'QA verified review');
 if not exists(select 1 from jsonb_array_elements(public.overback_my_review_options(o)) x where x->>'product_id'=p::text and x->>'status'='pending') then raise exception 'missing own review status';end if;
 if public.overback_product_review_summary(p)->>'count'<>'0' then raise exception 'pending review counted';end if;
 if r is distinct from public.overback_submit_product_review(o,p,4,'QA verified review') then raise exception 'review replay mismatch';end if;
 perform set_config('qa.review_id',r::text,true);
 if jsonb_array_length(public.overback_product_review_page(p,0))<>0 then raise exception 'pending review public';end if;
 begin perform public.overback_submit_product_review(o,p,1,'QA altered review');raise exception 'review overwrite accepted';exception when invalid_parameter_value then null;end;
 begin perform public.overback_submit_product_review(current_setting('qa.online_failed')::uuid,p,4,'QA failed delivery');raise exception 'failed delivery review accepted';exception when insufficient_privilege then null;end;
 begin perform public.overback_moderate_product_review(r,'approved','QA forbidden');raise exception 'customer moderation accepted';exception when insufficient_privilege then null;end;
 begin perform count(*) from overback_private.product_reviews;raise exception 'private review rows exposed';exception when insufficient_privilege then null;end;
end$$;
reset role;
update public.staff_memberships set role='owner' where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $$declare r uuid:=current_setting('qa.review_id')::uuid;begin
 if not exists(select 1 from jsonb_array_elements(public.overback_review_moderation_page('pending',0)) x where x->>'id'=r::text) then raise exception 'pending review missing';end if;
 if public.overback_moderate_product_review(r,'approved','QA moderation')<>'approved' then raise exception 'review approval failed';end if;
end$$;
reset role;
set local role anon;
select set_config('request.jwt.claims','{"role":"anon"}',true);
do $$declare result jsonb;begin
 if public.overback_product_review_summary(current_setting('qa.review_product')::uuid)->>'count'<>'1' or (public.overback_product_review_summary(current_setting('qa.review_product')::uuid)->>'average')::numeric<>4 then raise exception 'review summary mismatch';end if;
 result:=public.overback_product_review_page(current_setting('qa.review_product')::uuid,0);
 if jsonb_array_length(result)<>1 or result->0->>'rating'<>'4' or (result->0) ?| array['customer_id','order_id','id'] then raise exception 'public review privacy or content mismatch';end if;
 begin perform public.overback_review_moderation_page('pending',0);raise exception 'anonymous moderation access';exception when insufficient_privilege then null;end;
end$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
do $review_test$ declare a uuid:=auth.uid();r uuid:=current_setting('qa.review_id')::uuid;p uuid:=current_setting('qa.review_product')::uuid;o uuid:=current_setting('qa.online_good')::uuid;v uuid;op uuid:=gen_random_uuid();begin
 select (x->>'revision')::uuid into strict v from jsonb_array_elements(public.overback_my_review_options_v2(a,o)) x where x->>'review_id'=r::text;
 perform set_config('qa.review_old_revision',v::text,true);
 if public.overback_change_own_review(a,r,v,op,'edit',5,'QA revised review')<>op then raise exception 'edit failed';end if;
 if public.overback_change_own_review(a,r,v,op,'edit',5,'QA revised review')<>op then raise exception 'edit replay failed';end if;
 if public.overback_product_review_summary(p)->>'count'<>'0' then raise exception 'unmoderated edited review public';end if;
 begin perform public.overback_change_own_review(a,r,v,gen_random_uuid(),'withdraw',null,null);raise exception 'stale write accepted';exception when invalid_parameter_value then null;end;
 perform set_config('qa.review_new_revision',op::text,true);
end $review_test$;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $review_test$ declare r uuid:=current_setting('qa.review_id')::uuid;begin
 begin perform public.overback_moderate_product_review(r,'approved','QA legacy stale');raise exception 'legacy approval accepted';exception when invalid_parameter_value then null;end;
 begin perform public.overback_moderate_product_review_v2(r,current_setting('qa.review_old_revision')::uuid,'approved','QA stale');raise exception 'stale approval accepted';exception when invalid_parameter_value then null;end;
 if public.overback_moderate_product_review_v2(r,current_setting('qa.review_new_revision')::uuid,'approved','QA new version')<>'approved' then raise exception 'new approval failed';end if;
end $review_test$;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
do $review_test$ declare op uuid:=gen_random_uuid();r uuid:=current_setting('qa.review_id')::uuid;begin
 perform public.overback_change_own_review(auth.uid(),r,current_setting('qa.review_new_revision')::uuid,op,'withdraw',null,null);
 if public.overback_product_review_summary(current_setting('qa.review_product')::uuid)->>'count'<>'0' then raise exception 'withdrawal still public';end if;
 if not exists(select 1 from jsonb_array_elements(public.overback_my_review_options_v2(auth.uid(),current_setting('qa.online_good')::uuid)) x where x->>'review_id'=r::text and x->>'withdrawn'='true') then raise exception 'withdrawal missing';end if;
end $review_test$;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000020","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000021"}',true);
do $review_test$ begin
 begin perform public.overback_change_own_review(auth.uid(),current_setting('qa.review_id')::uuid,gen_random_uuid(),gen_random_uuid(),'withdraw',null,null);raise exception 'foreign review changed';exception when insufficient_privilege then null;end;
end $review_test$;
reset role;
rollback to savepoint qa_online_lifecycle;
release savepoint qa_online_lifecycle;
\echo 'Online customer lifecycle verified in isolated savepoint'
