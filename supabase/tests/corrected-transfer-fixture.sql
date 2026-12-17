reset role;
set constraints all immediate;
savepoint qa_checkout_completion;
set constraints all deferred;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
set local role authenticated;
do $test$
declare a uuid;area uuid;old_address uuid;new_address uuid;t uuid:=gen_random_uuid();q jsonb;h uuid;o uuid;ls jsonb:='[{"variant_id":"34050000-0000-4000-8000-000000000030","quantity":1}]';
begin
 select id,area_id into strict a,area from public.customer_addresses where active;
 insert into public.customer_addresses(area_id,recipient,phone,details,address_kind) values(area,'QA Address','777111222','QA delivery address','home') returning id into old_address;
 new_address:=public.overback_replace_customer_address_v2(old_address,area,'QA Address','777111222','QA changed address','work');
 if not exists(select 1 from public.customer_addresses where id=new_address and address_kind='work' and active) or not exists(select 1 from public.customer_addresses where id=old_address and address_kind='home' and not active) then raise exception 'address kind replacement mismatch';end if;
 perform public.overback_open_support_ticket(t,'QA private image','QA attachment',null);
 insert into storage.objects(bucket_id,name) values('support-images',t::text||'/'||t::text||'/image');
 if public.overback_support_image_ids(t)<>jsonb_build_array(t) then raise exception 'support attachment missing';end if;
 perform set_config('qa.checkout_support',t::text,true);
 q:=public.overback_checkout_quote(a,'SAR',ls);
 h:=(public.overback_reserve_checkout(gen_random_uuid(),a,'SAR',ls,q)->>'hold_id')::uuid;
 o:=public.overback_place_transfer_order(h,'12e40000-0000-4000-8000-000000000011');
 insert into storage.objects(bucket_id,name) values('payment-receipts',o::text||'/receipt');
 perform public.overback_submit_transfer(o,'QA-CORRECT-FIRST');
 if public.overback_customer_delivery_contact(o) is not null then raise exception 'premature courier exposure';end if;
 perform set_config('qa.checkout_correction_order',o::text,true);
end $test$;
reset role;
update public.staff_memberships set role='accountant',active=true where user_id='34050000-0000-4000-8000-000000000090';
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
set local role authenticated;
do $test$ declare o uuid:=current_setting('qa.checkout_correction_order')::uuid;begin
 if public.overback_review_proofs(array[o])->(o::text)->>'state' is distinct from 'original' then raise exception 'original not found'; end if;
 if public.overback_request_transfer_correction(o,'QA unreadable proof') is distinct from true then raise exception 'correction request failed';end if;
 begin
  perform public.overback_reject_reviewed_transfer(o,o::text||'/receipt','original','QA old decision');
  raise exception 'old decision ignored correction request';
 exception when invalid_parameter_value then if sqlerrm<>'receipt_changed' then raise; end if;end;
 begin perform public.overback_verify_transfer_with_hash(o,o::text||'/receipt',repeat('a',64),'QA-CORRECT-FIRST','104','QA old proof');raise exception 'old proof verified';exception when invalid_parameter_value then if sqlerrm<>'correction_pending' then raise;end if;end;
end $test$;
reset role;
select set_config('request.jwt.claims','{"sub":"13b00000-0000-4000-8000-000000000020","role":"authenticated","is_anonymous":false,"session_id":"13b00000-0000-4000-8000-000000000021"}',true);
set local role authenticated;
do $test$ declare t uuid:=current_setting('qa.checkout_support')::uuid;o uuid:=current_setting('qa.checkout_correction_order')::uuid;begin
 begin perform public.overback_support_image_ids(t);raise exception 'foreign attachment list accepted';exception when insufficient_privilege then null;end;
 if exists(select 1 from storage.objects where bucket_id='support-images' and name=t::text||'/'||t::text||'/image') then raise exception 'foreign attachment object exposed';end if;
 begin perform public.overback_review_proofs(array[o]);raise exception 'review notes exposed';exception when insufficient_privilege then null;end;
 begin perform public.overback_reject_reviewed_transfer(o,o::text||'/receipt','pending','QA customer');raise exception 'customer rejected payment';exception when insufficient_privilege then null;end;
 begin perform public.overback_transfer_correction_status(o);raise exception 'foreign correction accepted';exception when insufficient_privilege then null;end;
 begin perform public.overback_customer_delivery_contact(o);raise exception 'foreign courier lookup accepted';exception when insufficient_privilege then null;end;
end $test$;
reset role;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
set local role authenticated;
do $test$ declare o uuid:=current_setting('qa.checkout_correction_order')::uuid;p text;op uuid:=gen_random_uuid();a uuid;q jsonb;h uuid;o2 uuid;ls jsonb:='[{"variant_id":"34050000-0000-4000-8000-000000000030","quantity":1}]';begin
 begin perform public.overback_submit_corrected_receipt(o,'QA-CORRECT-FIRST',o::text||'/receipt');raise exception 'old image correction accepted';exception when invalid_parameter_value then null;end;
 p:=public.overback_reserve_corrected_receipt(o,op);
 if public.overback_reserve_corrected_receipt(o,op) is distinct from p then raise exception 'correction reservation replay';end if;
 insert into storage.objects(bucket_id,name) values('payment-receipts',p);
 if public.overback_submit_corrected_receipt(o,'QA-CORRECT-NEW',p) is distinct from true or public.overback_submit_corrected_receipt(o,'QA-CORRECT-NEW',p) is distinct from true then raise exception 'correction replay failed';end if;
 if not exists(select 1 from public.order_transfers where order_id=o and status='submitted' and receipt_path=p) then raise exception 'corrected proof missing';end if;
 perform set_config('qa.corrected_path',p,true);
 select id into a from public.customer_addresses where active and address_kind='other' order by created_at limit 1;
 q:=public.overback_checkout_quote(a,'SAR',ls);
 h:=(public.overback_reserve_checkout(gen_random_uuid(),a,'SAR',ls,q)->>'hold_id')::uuid;
 if current_setting('qa.single_transfer',true)='on' then
  begin
   perform public.overback_place_transfer_order(h,'12e40000-0000-4000-8000-000000000011');
   raise exception 'second transfer accepted under single transfer policy';
  exception when invalid_parameter_value then
   if sqlerrm<>'pending_transfer_exists' then raise;end if;
  end;
  perform set_config('qa.second_hold',h::text,true);
 else
 o2:=public.overback_place_transfer_order(h,'12e40000-0000-4000-8000-000000000011');
 insert into storage.objects(bucket_id,name) values('payment-receipts',o2::text||'/receipt');
 perform public.overback_submit_transfer(o2,'QA-CORRECT-SECOND');
 perform set_config('qa.checkout_second_order',o2::text,true);
 end if;
end $test$;
reset role;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
set local role authenticated;
do $test$ declare o uuid:=current_setting('qa.checkout_correction_order')::uuid;p text:=current_setting('qa.corrected_path');begin
 if public.overback_review_proofs(array[o])->(o::text)->>'path' is distinct from p then raise exception 'incorrect reviewed proof';end if;
 begin perform public.overback_review_transfer(o,'reject',null,null,'QA legacy');raise exception 'legacy rejected corrected proof';
 exception when invalid_parameter_value then if sqlerrm<>'receipt_changed' then raise; end if;end;
 begin perform public.overback_reject_reviewed_transfer(o,o::text||'/receipt','corrected','QA stale proof');raise exception 'wrong version rejected';
 exception when invalid_parameter_value then if sqlerrm<>'receipt_changed' then raise; end if;end;
 begin perform public.overback_reject_reviewed_transfer(o,p,'pending','QA stale status');raise exception 'wrong status rejected';
 exception when invalid_parameter_value then if sqlerrm<>'receipt_changed' then raise; end if;end;
 begin perform public.overback_reject_reviewed_transfer(o,p,null,'QA missing status');raise exception 'missing status rejected';
 exception when invalid_parameter_value then if sqlerrm<>'receipt_changed' then raise; end if;end;
 begin
  if public.overback_reject_reviewed_transfer(o,p,'corrected','QA no funds') is distinct from 'rejected' or
     public.overback_reject_reviewed_transfer(o,p,'corrected','QA no funds') is distinct from 'rejected'
  then raise exception 'reviewed rejection failed';end if;
  raise exception 'undo synthetic rejection' using errcode='Q1001';
 exception when sqlstate 'Q1001' then null;end;
 -- The reviewer must not verify a previously displayed, now superseded receipt.
 begin perform public.overback_verify_transfer_with_hash(o,o::text||'/receipt',repeat('a',64),'QA-CORRECT-FIRST','104','QA stale reviewer');raise exception 'superseded receipt verified';exception when invalid_parameter_value then if sqlerrm<>'receipt_changed' then raise;end if;end;
 begin perform public.overback_review_transfer(o,'verify','QA-CORRECT-NEW','104','QA unregistered proof');raise exception 'verification without hash accepted';exception when invalid_parameter_value then if sqlerrm<>'receipt_hash_required' then raise;end if;end;
 if public.overback_verify_transfer_with_hash(o,p,repeat('b',64),'QA-CORRECT-NEW','104','QA checked funds')<>'verified' or public.overback_verify_transfer_with_hash(o,p,repeat('b',64),'QA-CORRECT-NEW','104','QA checked funds')<>'verified' then raise exception 'hash verification replay';end if;
 begin perform public.overback_verify_transfer_with_hash(o,p,repeat('c',64),'QA-CORRECT-NEW','104','QA changed digest');raise exception 'verified digest overwritten';exception when invalid_parameter_value then if sqlerrm<>'receipt_hash_conflict' then raise;end if;end;
end $test$;
-- Under the original policy, the rejected conversion must leave the same hold usable.
reset role;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
set local role authenticated;
do $test$ declare o2 uuid;begin
 if current_setting('qa.single_transfer',true)='on' then
  o2:=public.overback_place_transfer_order(current_setting('qa.second_hold')::uuid,'12e40000-0000-4000-8000-000000000011');
  insert into storage.objects(bucket_id,name) values('payment-receipts',o2::text||'/receipt');
  perform public.overback_submit_transfer(o2,'QA-CORRECT-SECOND');
  perform set_config('qa.checkout_second_order',o2::text,true);
 end if;
end $test$;
reset role;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
set local role authenticated;
do $test$ declare o2 uuid:=current_setting('qa.checkout_second_order')::uuid;begin
 begin perform public.overback_verify_transfer_with_hash(o2,o2::text||'/receipt',repeat('b',64),'QA-CORRECT-SECOND','104','QA duplicate image');raise exception 'duplicate hash accepted';exception when invalid_parameter_value then if sqlerrm<>'duplicate_receipt_image' then raise;end if;end;
end $test$;
reset role;
set constraints all immediate;
do $test$ begin
 if (select count(*) from overback_private.ledger_journals where source_id=current_setting('qa.checkout_correction_order')::uuid and source_type='verified_transfer')<>1 then raise exception 'verification journal replay mismatch';end if;
 if exists(select 1 from overback_private.ledger_journals where source_id=current_setting('qa.checkout_second_order')::uuid) then raise exception 'duplicate proof posted funds';end if;
 if not exists(select 1 from overback_private.receipt_verification_hashes where order_id=current_setting('qa.checkout_correction_order')::uuid and receipt_path=current_setting('qa.corrected_path') and sha256=repeat('b',64)) then raise exception 'wrong receipt digest recorded';end if;
 if exists(select 1 from overback_private.receipt_verification_hashes where order_id=current_setting('qa.checkout_second_order')::uuid) then raise exception 'failed duplicate retained a hash claim';end if;
 if (select count(*) from overback_private.payment_notification_events where order_id=current_setting('qa.checkout_correction_order')::uuid and status='correction_requested')<>1 or (select count(*) from overback_private.payment_notification_events where order_id=current_setting('qa.checkout_correction_order')::uuid and status='correction_submitted')<>1 or (select count(*) from overback_private.payment_notification_events where order_id=current_setting('qa.checkout_correction_order')::uuid and status='verified')<>1 then raise exception 'duplicate or missing payment lifecycle notification';end if;
end $test$;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
set local role authenticated;
do $test$ declare events jsonb;ev text;begin
 events:=public.overback_notification_inbox_v2(0);
 select x->>'event_key' into ev from jsonb_array_elements(events)x where x->>'kind'='payment' and x->>'status'='verified' and x->>'target_id'=current_setting('qa.checkout_correction_order');
 if ev is null or not public.overback_read_notification(ev) then raise exception 'payment notification missing';end if;
 if not exists(select 1 from jsonb_array_elements(public.overback_notification_inbox_v2(0))x where x->>'event_key'=ev and x->>'is_read'='true') then raise exception 'payment notification acknowledgement missing';end if;
end $test$;
do $test$ declare a uuid:=current_setting('qa.checkout_correction_order')::uuid;b uuid:=current_setting('qa.checkout_second_order')::uuid;v jsonb;inbox jsonb;begin
 if (select order_number from public.customer_orders where id=a) is null or (select order_number from public.customer_orders where id=a)=(select order_number from public.customer_orders where id=b) then raise exception 'order number missing or repeated';end if;
 v:=public.overback_customer_order_display(a);
 if (v->>'discount')::numeric<>0 then raise exception 'full price incorrectly discounted';end if;
 inbox:=public.overback_notification_inbox_filtered(0,'payment',true);
 if not exists(select 1 from jsonb_array_elements(inbox->'rows') x where x->>'target_id'=a::text and x->>'status'='verified') or exists(select 1 from jsonb_array_elements(inbox->'rows') x where x->>'kind'<>'payment') then raise exception 'payment filter mismatch';end if;
 if exists(select 1 from jsonb_array_elements(public.overback_notification_inbox_filtered(0,'unread',true)->'rows') x where (x->>'is_read')::boolean) then raise exception 'read event in unread filter';end if;
 if exists(select 1 from jsonb_array_elements(public.overback_notification_inbox_filtered(0,'all',false)->'rows') x where x->>'kind'='payment') then raise exception 'payment flag ignored';end if;
end $test$;
reset role;
select set_config('request.jwt.claims','{"sub":"13b00000-0000-4000-8000-000000000020","role":"authenticated","is_anonymous":false,"session_id":"13b00000-0000-4000-8000-000000000021"}',true);
set local role authenticated;
do $test$ declare a uuid:=current_setting('qa.checkout_correction_order')::uuid;begin
 if not overback_private.checkout_customer() then raise exception 'cross-account QA fixture must have a verified live session';end if;
 begin perform public.overback_customer_order_display(a);raise exception 'foreign display exposed';exception when insufficient_privilege then null;end;
 if exists(select 1 from jsonb_array_elements(public.overback_notification_inbox_filtered(0,'all',true)->'rows') x where x->>'target_id'=a::text) then raise exception 'foreign notification exposed';end if;
end $test$;
reset role;
