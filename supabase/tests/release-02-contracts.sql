-- Verify the PostgREST signatures actually consumed by the two applications.
do $qa$
declare contract record; target regprocedure;
begin
 for contract in select * from (values
  ('overback_prepare_missing_finance_accounts()',''),
  ('overback_customer_order_timeline(uuid)','p_order'),
  ('overback_support_image_ids(uuid)','p_ticket'),
  ('overback_customer_delivery_contact(uuid)','p_order'),
  ('overback_request_transfer_correction(uuid,text)','p_order,p_note'),
  ('overback_transfer_correction_status(uuid)','p_order'),
  ('overback_reserve_corrected_receipt(uuid,uuid)','p_order,p_operation'),
  ('overback_submit_corrected_receipt(uuid,text,text)','p_order,p_reference,p_path'),
  ('overback_verify_transfer_with_hash(uuid,text,text,text,text,text)','p_order,p_path,p_hash,p_reference,p_amount,p_note'),
  ('overback_notification_inbox_filtered(integer,text,boolean)','p_page,p_filter,p_payments'),
  ('overback_customer_order_display(uuid)','p_order'),
  ('overback_save_store_public_preferences(uuid,uuid,text[],text,text)','p_actor,p_revision,p_order,p_email,p_phone'),
  ('overback_own_password_capability(uuid)','p_actor'),
  ('overback_account_erasure_avatar_present(uuid,uuid)','p_actor,p_request'),
  ('overback_own_support_conversation_summaries(uuid[])','p_ids'),
  ('overback_acknowledge_support_replies(uuid,uuid[])','p_ticket,p_messages'),
  ('overback_register_push_device(uuid,text,text)','p_user,p_token,p_platform'),
  ('overback_unregister_push_device(uuid,uuid)','p_user,p_device'),
  ('overback_review_proofs(uuid[])','p_orders'),
  ('overback_reject_reviewed_transfer(uuid,text,text,text)','p_order,p_path,p_state,p_note'),
  ('overback_store_overview(date,date)','p_from,p_to')
 ) as signatures(signature,params) loop
  target:=('public.'||contract.signature)::regprocedure;
  if not exists(select 1 from pg_proc where oid=target and not prosecdef
    and coalesce(array_to_string(proargnames,','),'')=contract.params)
    or not has_function_privilege('authenticated',target,'execute')
    or has_function_privilege('anon',target,'execute')
  then raise exception 'Invalid application contract %',contract.signature;end if;
 end loop;
 perform order_number from public.customer_orders limit 0;
 perform historical_image_path from public.customer_order_lines limit 0;
 if (select count(*) from storage.buckets where id in ('support-images','customer-avatars','payment-receipts') and public=false)<>3 then
   raise exception 'Expected private media buckets';
 end if;
 if exists(select from pg_trigger where tgrelid='public.order_transfers'::regclass and tgname='require_receipt_verification_hash') then
   raise exception 'Receipt enforcement must be a separate cutover';
 end if;
end $qa$;
