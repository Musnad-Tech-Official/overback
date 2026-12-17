-- Runs only inside qa_checkout_completion after hashed verification of the corrected image.
set constraints all deferred;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
set local role authenticated;
do $test$
declare
 o uuid:=current_setting('qa.checkout_correction_order')::uuid;
 account uuid:='12e40000-0000-4000-8000-000000000010';
 r jsonb;
begin
 if public.overback_cancel_verified_prepaid(o,'QA agreed cancellation') is distinct from 'cancelled' then
  raise exception 'corrected transfer cancellation failed';
 end if;
 select x into strict r from jsonb_array_elements(public.overback_failed_prepaid_queue(0)) x where x->>'order_id'=o::text;
 if r->>'status' is distinct from 'pending' or r->>'account_id' is distinct from account::text
   or (r->>'amount')::numeric is distinct from 104 or r->>'currency_code' is distinct from 'SAR' then
  raise exception 'wrong corrected refund details';
 end if;
 begin
  perform public.overback_refund_failed_prepaid(o,gen_random_uuid(),'QA-CORRECT-REFUND','QA wrong account');
  raise exception 'wrong account accepted';
 exception when invalid_parameter_value then
  if sqlerrm<>'return_original_account_required' then raise;end if;
 end;
end $test$;
reset role;
set constraints all immediate;
do $test$ begin
 if exists(select 1 from overback_private.failed_prepaid_refunds where order_id=current_setting('qa.checkout_correction_order')::uuid)
 then raise exception 'cancellation posted a refund';end if;
end $test$;
set constraints all deferred;
set local role authenticated;
do $test$
declare
 o uuid:=current_setting('qa.checkout_correction_order')::uuid;
 account uuid:='12e40000-0000-4000-8000-000000000010';
begin
 for i in 1..2 loop
  if public.overback_refund_failed_prepaid(o,account,'QA-CORRECT-REFUND','QA actual payout') is distinct from 'refunded'
  then raise exception 'corrected refund not replayable';end if;
 end loop;
 begin
  perform public.overback_refund_failed_prepaid(o,account,'QA-CONFLICT','QA actual payout');
  raise exception 'conflicting refund reference accepted';
 exception when invalid_parameter_value then
  if sqlerrm<>'return_refund_conflict' then raise;end if;
 end;
end $test$;
reset role;
set constraints all immediate;
do $test$
declare o uuid:=current_setting('qa.checkout_correction_order')::uuid;
begin
 if (select count(*) from overback_private.ledger_journals where source_id=o)<>2
 or (select count(*) from overback_private.ledger_journals where source_id=o and source_type='failed_prepaid_refund')<>1
 or (select sum(l.debit_yer-l.credit_yer) from overback_private.ledger_journals j join overback_private.ledger_lines l on l.journal_id=j.id where j.source_id=o and l.account_code='2200') is distinct from 0
 or exists(select 1 from public.inventory_movements where request_id=o)
 then raise exception 'corrected transfer refund ledger or stock mismatch';end if;
end $test$;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
do $test$
declare o uuid:=current_setting('qa.checkout_correction_order')::uuid;r jsonb;
begin
 select x into strict r from jsonb_array_elements(public.overback_my_failed_refunds(array[o])) x;
 if (r->>'amount')::numeric is distinct from 104 or jsonb_typeof(r->'amount') is distinct from 'string'
 or r-'amount' is distinct from jsonb_build_object('order_id',o,'currency_code','SAR','status','refunded')
 then raise exception 'corrected refund customer projection mismatch';end if;
end $test$;
select set_config('request.jwt.claims','{"sub":"13b00000-0000-4000-8000-000000000020","role":"authenticated","is_anonymous":false,"session_id":"13b00000-0000-4000-8000-000000000021"}',true);
do $test$ begin
 if public.overback_my_failed_refunds(array[current_setting('qa.checkout_correction_order')::uuid]) is distinct from '[]'::jsonb
 then raise exception 'foreign refund visible';end if;
end $test$;
reset role;
\echo 'Corrected receipt through cancellation, refund, ledger and customer isolation passed'
