-- Stage 11C2: verified transfer accounting candidate; no live activation.
-- Receipts are evidence, not cash. Recognize confirmed funds as customer advances.
-- Foreign amounts use the immutable checkout rate, not today's rate or the catalog base total.
create or replace function overback_private.review_transfer(p_order uuid,p_action text,p_reference text,p_amount text,p_note text)
returns text language plpgsql volatile security definer set search_path='' as $fn$
declare t public.order_transfers%rowtype;o public.customer_orders%rowtype;ref text:=upper(btrim(p_reference));note text:=btrim(p_note);amount numeric;
begin
 if not overback_private.payment_manager() then raise exception 'payment_access_denied' using errcode='42501';end if;
 if p_action is null or p_action not in ('verify','reject') or note is null or char_length(note) not between 3 and 500 then raise exception 'invalid_review' using errcode='22023';end if;
 -- Common accounting lock before any order, transfer or destination row locks.
 perform pg_advisory_xact_lock(994116);
 select * into o from public.customer_orders where id=p_order and payment_method='manual_transfer' for update;
 if not found then raise exception 'order_unavailable' using errcode='42501';end if;
 select * into strict t from public.order_transfers where order_id=o.id for update;
 if p_action='verify' then
  if ref is null or ref !~ '^[A-Z0-9][A-Z0-9._/-]{0,119}$' or p_amount is null or p_amount !~ '^[0-9]{1,24}(\.[0-9]{1,2})?$' then raise exception 'invalid_payment_record' using errcode='22023';end if;
  amount:=p_amount::numeric;
  if t.status='verified' and t.verified_reference=ref and t.verified_amount=amount then return 'verified';end if;
  if o.status<>'pending_confirmation' or t.status<>'submitted' or amount<>t.expected_amount or o.currency_code<>t.currency_code then raise exception 'payment_mismatch' using errcode='22023';end if;
  update public.order_transfers set status='verified',verified_reference=ref,verified_amount=amount,reviewed_by=auth.uid(),reviewed_at=clock_timestamp(),review_note=note where order_id=o.id;
  -- Actual order confirmation remains a separate authorized sales operation.
  return 'verified';
 else
  if t.status='rejected' then return 'rejected';end if;
  if o.status<>'pending_confirmation' or t.status not in ('awaiting_proof','submitted') then raise exception 'invalid_transfer_state' using errcode='22023';end if;
  -- Do not reject a not-yet-submitted receipt during its upload window.
  if t.status='awaiting_proof' and (t.proof_due_at>clock_timestamp() or exists(select 1 from storage.objects s where s.bucket_id='payment-receipts' and s.name=o.id::text||'/receipt')) then raise exception 'proof_window_open' using errcode='22023';end if;
  update public.order_transfers set status='rejected',reviewed_by=auth.uid(),reviewed_at=clock_timestamp(),review_note=note where order_id=o.id;
  update public.customer_orders set status='cancelled',updated_at=clock_timestamp() where id=o.id;
  update overback_private.checkout_holds set released_at=coalesce(released_at,clock_timestamp()) where id=o.hold_id;
  insert into overback_private.order_events(order_id,actor_id,previous_status,new_status,reason) values(o.id,auth.uid(),o.status,'cancelled','transfer_rejected_no_funds');
  return 'rejected';
 end if;
end $fn$;

create function overback_private.post_verified_transfer_accounting()
returns trigger language plpgsql security definer set search_path='' as $fn$
declare o public.customer_orders%rowtype; a overback_private.finance_subaccounts%rowtype;
 rate numeric; rid uuid; amount_yer numeric; jid uuid;
begin
 if old.status='verified' then
  if new is distinct from old then raise exception 'verified_transfer_immutable' using errcode='55000';end if;
  return new;
 end if;
 if new.status<>'verified' or not exists(select 1 from overback_private.accounting_cutover) then return new;end if;
 if old.status<>'submitted' or new.reviewed_by is distinct from auth.uid() or not overback_private.payment_manager() then raise exception 'transfer_accounting_source_mismatch' using errcode='23514';end if;
 perform pg_advisory_xact_lock(994115);
 select * into strict o from public.customer_orders where id=new.order_id;
 if o.payment_method<>'manual_transfer' or o.status<>'pending_confirmation'
 or new.currency_code is distinct from o.currency_code or new.verified_amount is distinct from o.total_display
 or new.destination_snapshot->>'currency_code' is distinct from new.currency_code then raise exception 'transfer_accounting_source_mismatch' using errcode='23514';end if;
 select s.* into a from overback_private.finance_destination_links l
 join overback_private.finance_subaccounts s on s.id=l.subaccount_id
 join public.payment_destinations d on d.id=l.destination_id
 where l.destination_id=new.destination_id and s.currency_code=new.currency_code and s.kind=d.kind
 and s.control_code='1110' and d.currency_code=new.currency_code
 and d.kind=new.destination_snapshot->>'kind'
 and lower(btrim(d.provider))=lower(btrim(new.destination_snapshot->>'provider'))
 and lower(d.account_number)=lower(new.destination_snapshot->>'account_number');
 if not found or overback_private.finance_account_state(a.id)<>'active' then raise exception 'transfer_finance_account_required' using errcode='22023';end if;
 rate:=(o.quote->>'yer_per_unit')::numeric;rid:=(o.quote->>'rate_id')::uuid;
 if o.quote->>'currency' is distinct from new.currency_code or rate is null or rate<=0
 or (new.currency_code='YER' and (rate<>1 or rid is not null))
 or (new.currency_code<>'YER' and not exists(select 1 from overback_private.exchange_rate_history h where h.id=rid and h.region_id=o.region_id and h.currency_code=new.currency_code and h.yer_per_unit=rate))
 then raise exception 'transfer_accounting_rate_mismatch' using errcode='23514';end if;
 amount_yer:=round(new.verified_amount*rate,6);
 if amount_yer<=0 then raise exception 'transfer_accounting_zero_value' using errcode='22023';end if;
 jid:=overback_private.post_journal('verified_transfer',new.order_id,'حوالة مستلمة مقدماً من العميل',new.reviewed_by,jsonb_build_array(
 jsonb_build_object('account','1110','debit',amount_yer::text,'credit','0'),
 jsonb_build_object('account','2200','debit','0','credit',amount_yer::text)));
 insert into overback_private.finance_subledger_lines(journal_id,line_no,subaccount_id,currency_code,original_amount,rate_id,yer_per_unit,amount_yer)
 values(jid,1,a.id,new.currency_code,new.verified_amount,rid,rate,amount_yer);
 return new;
end $fn$;
revoke all on function overback_private.post_verified_transfer_accounting() from public,anon,authenticated;
create trigger verified_transfer_accounting after update on public.order_transfers for each row execute function overback_private.post_verified_transfer_accounting();

create function overback_private.assert_transfer_accounting()
returns trigger language plpgsql set search_path='' as $fn$
begin
 if new.source_type='verified_transfer' and not exists(
 select 1 from public.order_transfers t join public.customer_orders o on o.id=t.order_id
 join overback_private.finance_destination_links m on m.destination_id=t.destination_id
 join overback_private.finance_subledger_lines s on s.journal_id=new.id and s.line_no=1 and s.subaccount_id=m.subaccount_id
 join overback_private.ledger_lines l on l.journal_id=s.journal_id and l.line_no=s.line_no
 join overback_private.ledger_lines c on c.journal_id=new.id and c.line_no=2
 where t.order_id=new.source_id and t.status='verified' and t.reviewed_by=new.actor_id
 and s.currency_code=t.currency_code and s.original_amount=t.verified_amount
 and s.rate_id is not distinct from (o.quote->>'rate_id')::uuid and s.yer_per_unit=(o.quote->>'yer_per_unit')::numeric
 and l.account_code='1110' and l.debit_yer=s.amount_yer and c.account_code='2200' and c.credit_yer=s.amount_yer and new.line_count=2)
 then raise exception 'transfer_subledger_incomplete' using errcode='23514';end if;
 return null;
end $fn$;
revoke all on function overback_private.assert_transfer_accounting() from public,anon,authenticated;
create constraint trigger transfer_accounting_complete after insert on overback_private.ledger_journals deferrable initially deferred for each row execute function overback_private.assert_transfer_accounting();
