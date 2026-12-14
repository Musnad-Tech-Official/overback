-- Presence check supplements the behavioral tests in verify-hosted-commerce-upgrade.
do $$
declare rpc text;
begin
 perform 'public.store_public_preferences'::regclass;
 foreach rpc in array array[
  'overback_save_store_public_preferences',
  'overback_account_erasure_avatar_present',
  'overback_support_image_ids',
  'overback_customer_delivery_contact',
  'overback_customer_order_display',
  'overback_claim_push_batch',
  'overback_customer_order_timeline',
  'overback_request_transfer_correction',
  'overback_acknowledge_support_replies',
  'overback_finish_push_attempt',
  'overback_notification_inbox_v2',
  'overback_verify_transfer_with_hash',
  'overback_replace_customer_address_v2',
  'overback_own_support_conversation_summaries',
  'overback_reserve_corrected_receipt',
  'overback_transfer_correction_status',
  'overback_customer_referral_v2',
  'overback_submit_corrected_receipt',
  'overback_notification_inbox_filtered',
  'overback_prepare_missing_finance_accounts',
  'overback_own_password_capability'
 ] loop
  if not exists(select 1 from pg_proc where pronamespace='public'::regnamespace
                and proname=rpc and prokind='f') then
   raise exception 'Missing feature contract %',rpc;
  end if;
 end loop;
end $$;
