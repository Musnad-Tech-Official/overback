-- Local rollback only, after earlier catalog, inventory and reservation tests.
create temporary table qa_transfers(destination_id uuid,order_id uuid,hold_id uuid);
grant select,insert,update on qa_transfers to authenticated;
update public.staff_memberships set role='accountant',active=true where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
insert into storage.objects(bucket_id,name) values('catalog-media','payment-logos/00000000-0000-4000-8000-000000000001.webp');
do $logo$ begin
 begin insert into storage.objects(bucket_id,name) values('catalog-media','payment-logos/bad.svg');raise exception 'unsafe logo allowed';exception when insufficient_privilege then null;end;
 begin insert into public.payment_destinations(kind,provider,beneficiary,account_number,currency_code,logo_path) values('bank','QA missing','QA merchant','QA-999','YER','payment-logos/00000000-0000-4000-8000-000000000099.webp');raise exception 'missing logo allowed';exception when check_violation then null;end;
end $logo$;
with d as (insert into public.payment_destinations(kind,provider,beneficiary,account_number,currency_code,active,logo_path) values('wallet','QA provider','QA merchant','QA-123','YER',true,'payment-logos/00000000-0000-4000-8000-000000000001.webp') returning id) insert into qa_transfers(destination_id) select id from d;
insert into public.payment_destinations(kind,provider,beneficiary,account_number,currency_code,active) values('bank','QA hidden','QA merchant','QA-456','YER',false);
reset role;
set local role anon;
do $$begin
 begin perform count(*) from public.payment_destinations;raise exception 'guest destination read';exception when insufficient_privilege then null;end;
 begin perform public.overback_receipt_present(null);raise exception 'guest receipt presence';exception when insufficient_privilege then null;end;
 begin perform public.overback_place_transfer_order(null,null);raise exception 'guest transfer';exception when insufficient_privilege then null;end;
end$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
do $$declare a uuid;q jsonb;r jsonb;h uuid;o uuid;d uuid;path text;op uuid:=gen_random_uuid();lines jsonb:='[{"variant_id":"34050000-0000-4000-8000-000000000030","quantity":2}]';begin
 if (select count(*) from public.payment_destinations)<>1 then raise exception 'destination visibility';end if;
 begin insert into storage.objects(bucket_id,name) values('catalog-media','payment-logos/00000000-0000-4000-8000-000000000002.webp');raise exception 'customer logo upload allowed';exception when insufficient_privilege then null;end;
 update public.payment_destinations set logo_path=null;if found then raise exception 'customer logo change';end if;
 select destination_id into strict d from qa_transfers;
 select id into strict a from public.customer_addresses where active;
 q:=public.overback_checkout_quote(a,'YER',lines);
 r:=public.overback_reserve_checkout('39000000-0000-4000-8000-000000000091',a,'YER',lines,q);
 h:=(r->>'hold_id')::uuid;
 o:=public.overback_place_transfer_order(h,d);
 if o is distinct from public.overback_place_transfer_order(h,d) then raise exception 'duplicate transfer order';end if;
 begin perform public.overback_place_cod_order(h);raise exception 'payment method changed';exception when invalid_parameter_value then null;end;
 if not exists(select 1 from public.order_transfers where order_id=o and expected_amount=(q->>'total_display')::numeric and status='awaiting_proof') then raise exception 'transfer snapshot missing';end if;
 if (select destination_snapshot->>'logo_path' from public.order_transfers where order_id=o) is distinct from 'payment-logos/00000000-0000-4000-8000-000000000001.webp' then raise exception 'logo snapshot missing';end if;
 if public.overback_receipt_present(o) then raise exception 'missing receipt reported present';end if;
 begin perform public.overback_submit_transfer(o,'QA-ref');raise exception 'missing receipt accepted';exception when invalid_parameter_value then null;end;
 begin perform public.overback_change_order(o,'cancel');raise exception 'generic transfer cancel';exception when invalid_parameter_value then null;end;
 begin perform public.overback_review_transfer(o,'verify','QA-REF',q->>'total_display','QA checked');raise exception 'customer review';exception when insufficient_privilege then null;end;
 begin insert into storage.objects(bucket_id,name) values('payment-receipts','other/receipt');raise exception 'arbitrary upload';exception when insufficient_privilege then null;end;
 insert into storage.objects(bucket_id,name) values('payment-receipts',o::text||'/receipt');
 if not public.overback_receipt_present(o) then raise exception 'existing receipt not recovered';end if;
 if public.overback_receipt_draft(auth.uid(),o)->>'path'<>o::text||'/receipt' then raise exception 'original draft missing';end if;
 begin insert into storage.objects(bucket_id,name) values('payment-receipts',o::text||'/receipt-v1');raise exception 'unreserved replacement upload';exception when insufficient_privilege then null;end;
 path:=public.overback_reserve_receipt_replacement(auth.uid(),o,o::text||'/receipt',op);
 if path<>o::text||'/receipt-v1' or public.overback_reserve_receipt_replacement(auth.uid(),o,o::text||'/receipt',op)<>path then raise exception 'replacement allocation replay failed';end if;
 insert into storage.objects(bucket_id,name) values('payment-receipts',path);
 if public.overback_receipt_draft(auth.uid(),o)->>'path'<>path then raise exception 'replacement not current';end if;
 begin perform public.overback_submit_transfer(o,'QA-ref');raise exception 'legacy stale submission accepted';exception when invalid_parameter_value then null;end;
 begin perform public.overback_reserve_receipt_replacement(auth.uid(),o,o::text||'/receipt',gen_random_uuid());raise exception 'stale replacement accepted';exception when invalid_parameter_value then null;end;
 if public.overback_submit_transfer_receipt(auth.uid(),o,'QA-ref',path)<>'submitted' then raise exception 'versioned submit failed';end if;
 if public.overback_submit_transfer_receipt(auth.uid(),o,'QA-ref',path)<>'submitted' then raise exception 'versioned replay failed';end if;
 if (select receipt_path from public.order_transfers where order_id=o)<>path then raise exception 'wrong submitted image';end if;
 update storage.objects set name=o::text||'/receipt-v2' where bucket_id='payment-receipts' and name=path;
 if found then raise exception 'submitted replacement renamed';end if;
 delete from storage.objects where bucket_id='payment-receipts' and name=path;
 if found then raise exception 'submitted replacement deleted';end if;
 begin insert into storage.objects(bucket_id,name) values('payment-receipts',o::text||'/receipt-v2');raise exception 'late replacement accepted';exception when insufficient_privilege then null;end;
 begin perform public.overback_reserve_receipt_replacement(auth.uid(),o,path,gen_random_uuid());raise exception 'submitted replacement allowed';exception when invalid_parameter_value then null;end;
 update qa_transfers set order_id=o,hold_id=h;
end$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000020","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000021"}',true);
do $$declare o uuid;begin
 select order_id into strict o from qa_transfers;
 if exists(select 1 from public.order_transfers) or exists(select 1 from storage.objects where bucket_id='payment-receipts') then raise exception 'transfer privacy leak';end if;
 begin perform public.overback_receipt_draft(auth.uid(),o);raise exception 'cross-user draft';exception when insufficient_privilege then null;end;
 begin perform public.overback_reserve_receipt_replacement(auth.uid(),o,o::text||'/receipt-v1',gen_random_uuid());raise exception 'cross-user replacement';exception when insufficient_privilege then null;end;
 begin perform public.overback_submit_transfer_receipt(auth.uid(),o,'QA-other',o::text||'/receipt-v1');raise exception 'cross-user versioned submit';exception when insufficient_privilege then null;end;
 begin perform public.overback_receipt_present(o);raise exception 'cross-user receipt presence';exception when insufficient_privilege then null;end;
 begin perform public.overback_submit_transfer(o,'QA-other');raise exception 'cross-user submission';exception when insufficient_privilege then null;end;
end$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $$begin
 if exists(select from public.customer_orders o where public.overback_can_confirm(o)) then
   raise exception 'accountant cannot confirm orders';
 end if;
end$$;
reset role;
update public.staff_memberships set role='sales' where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
do $$declare target uuid;begin
 select order_id into strict target from qa_transfers;
 if not exists(select from public.customer_orders o where o.id=target and public.overback_can_confirm(o) is false)
 then raise exception 'sales must wait for submitted proof review';end if;
 if exists(select from public.order_transfers where order_id=target)
 then raise exception 'sales should not read transfer details';end if;
end$$;
reset role;
update public.staff_memberships set role='accountant' where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
do $$declare o uuid;amount text;begin
 select order_id into strict o from qa_transfers;
 select expected_amount::text into strict amount from public.order_transfers where order_id=o;
 if not exists(select 1 from storage.objects where bucket_id='payment-receipts' and name=o::text||'/receipt-v1') then raise exception 'reviewer cannot access selected receipt';end if;
 begin perform public.overback_review_transfer(o,'verify','QA-REF','1','QA checked');raise exception 'wrong amount accepted';exception when invalid_parameter_value then null;end;
 if public.overback_review_transfer(o,'verify','QA-REF',amount,'QA checked actual funds')<>'verified' then raise exception 'review failed';end if;
 begin perform public.overback_review_transfer(o,'reject',null,null,'QA rejected');raise exception 'verified transfer rejected';exception when invalid_parameter_value then null;end;
end$$;
reset role;
update public.staff_memberships set role='sales' where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $$declare o uuid;begin
 select order_id into strict o from qa_transfers;
 if not exists(select from public.customer_orders ord where ord.id=o and public.overback_can_confirm(ord))
 then raise exception 'verified transfer missing from confirmation queue';end if;
 if public.overback_change_order(o,'confirm')<>'confirmed' then raise exception 'verified order confirm failed';end if;
 if exists(select from public.customer_orders ord where ord.id=o and public.overback_can_confirm(ord))
 then raise exception 'confirmed order remained in queue';end if;
 begin perform public.overback_change_order(o,'cancel');raise exception 'paid order cancelled';exception when invalid_parameter_value then null;end;
 if exists(select 1 from storage.objects where bucket_id='payment-receipts') then raise exception 'sales receipt access';end if;
end$$;
reset role;

-- Verify a duplicate bank reference cannot be accepted for another order,
-- even when differently cased; and rejecting an unpaid order releases only its allocation.
create temporary table qa_transfer_second(order_id uuid,hold_id uuid);
grant select,insert on qa_transfer_second to authenticated;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
do $$declare a uuid;q jsonb;r jsonb;h uuid;o uuid;d uuid;lines jsonb:='[{"variant_id":"34050000-0000-4000-8000-000000000030","quantity":1}]';begin
 select destination_id into strict d from qa_transfers;
 select id into strict a from public.customer_addresses where active;
 q:=public.overback_checkout_quote(a,'YER',lines);
 r:=public.overback_reserve_checkout('39000000-0000-4000-8000-000000000092',a,'YER',lines,q);
 h:=(r->>'hold_id')::uuid;
 o:=public.overback_place_transfer_order(h,d);
 insert into storage.objects(bucket_id,name) values('payment-receipts',o::text||'/receipt');
 if public.overback_submit_transfer(o,'qa-ref')<>'submitted' then raise exception 'second submit failed';end if;
 if public.overback_submit_transfer(o,'qa-ref')<>'submitted' then raise exception 'submission retry failed';end if;
 -- A submitted claim is immutable; a retry with different reference must fail.
 begin perform public.overback_submit_transfer(o,'different');raise exception 'reference changed';exception when invalid_parameter_value then null;end;
 if exists(select 1 from storage.objects where bucket_id='payment-receipts' and name=o::text||'/receipt' and id is null) then raise exception 'missing object id';end if;
 update storage.objects set name='renamed' where bucket_id='payment-receipts' and name=o::text||'/receipt';
 if found then raise exception 'receipt renamed';end if;
 delete from storage.objects where bucket_id='payment-receipts' and name=o::text||'/receipt';
 if found then raise exception 'receipt deleted';end if;
 insert into qa_transfer_second values(o,h);
end$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $$declare o uuid;begin
 select order_id into strict o from qa_transfer_second;
 begin perform public.overback_change_order(o,'confirm');raise exception 'unverified order confirmed';exception when invalid_parameter_value then null;end;
 begin perform public.overback_review_transfer(o,'reject',null,null,'QA sales rejection');raise exception 'sales payment review';exception when insufficient_privilege then null;end;
end$$;
reset role;
update public.staff_memberships set role='accountant' where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $$declare o uuid;amount text;begin
 select order_id into strict o from qa_transfer_second;
 select expected_amount::text into strict amount from public.order_transfers where order_id=o;
 begin perform public.overback_review_transfer(o,'verify','qa-ref',amount,'QA duplicate reference');raise exception 'duplicate verified reference accepted';exception when unique_violation then null;end;
 if not exists(select 1 from public.order_transfers where order_id=o and status='submitted' and verified_reference is null) then raise exception 'duplicate failure changed transfer';end if;
 if public.overback_review_transfer(o,'reject',null,null,'QA checked no funds received')<>'rejected' then raise exception 'reject failed';end if;
 if public.overback_review_transfer(o,'reject',null,null,'QA checked no funds received')<>'rejected' then raise exception 'reject retry failed';end if;
end$$;
reset role;
do $$begin
 if not exists(select 1 from public.customer_orders o join qa_transfer_second x on o.id=x.order_id where o.status='cancelled') then raise exception 'rejected order not cancelled';end if;
 if not exists(select 1 from overback_private.checkout_holds h join qa_transfer_second x on h.id=x.hold_id where h.released_at is not null) then raise exception 'rejection did not release stock';end if;
 if not exists(select 1 from public.customer_orders o join qa_transfers x on o.id=x.order_id where o.status='confirmed') then raise exception 'first paid order changed';end if;
 if (select sum(overback_private.held_quantity(id)) from public.inventory_lots)<>2 then raise exception 'rejection changed paid allocation';end if;
 if (select quantity from public.inventory_balances where variant_id='34050000-0000-4000-8000-000000000030')<>13 then raise exception 'payment review changed physical inventory';end if;
end$$;
