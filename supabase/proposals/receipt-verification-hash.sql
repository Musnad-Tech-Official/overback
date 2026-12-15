-- Candidate: trusted dashboard computes SHA-256 of the exact private object bytes.
-- Unique digest claim and existing verification/ledger operation share a transaction.
-- Apply only with upgraded dashboard and qualification. Existing historical approvals
-- require separate audited backfill; arbitrary transformed images are not byte duplicates.
create table overback_private.receipt_verification_hashes(
 order_id uuid primary key references public.order_transfers(order_id) on delete restrict,
 receipt_path text not null,sha256 text not null unique check(sha256 ~ '^[a-f0-9]{64}$'),
 reviewed_by uuid not null,created_at timestamptz not null default clock_timestamp()
);
alter table overback_private.receipt_verification_hashes enable row level security;
revoke all on overback_private.receipt_verification_hashes from public,anon,authenticated;
create function overback_private.require_receipt_verification_hash()
returns trigger language plpgsql security definer set search_path='' as $fn$
begin
 if new.status='verified' and old.status is distinct from new.status and not exists(select 1 from overback_private.receipt_verification_hashes h where h.order_id=new.order_id and h.receipt_path=new.receipt_path) then raise exception 'receipt_hash_required' using errcode='22023';end if;
 return new;
end $fn$;
revoke all on function overback_private.require_receipt_verification_hash() from public,anon,authenticated;
create trigger require_receipt_verification_hash before update on public.order_transfers for each row execute function overback_private.require_receipt_verification_hash();
create function overback_private.verify_transfer_with_hash(p_order uuid,p_path text,p_hash text,p_reference text,p_amount text,p_note text)
returns text language plpgsql volatile security definer set search_path='' as $fn$
declare o public.customer_orders%rowtype;t public.order_transfers%rowtype;prior overback_private.receipt_verification_hashes%rowtype;result text;
begin
 if not overback_private.payment_manager() then raise exception 'payment_access_denied' using errcode='42501';end if;
 if p_hash is null or p_hash !~ '^[a-f0-9]{64}$' then raise exception 'invalid_receipt_hash' using errcode='22023';end if;
 perform pg_advisory_xact_lock(994116);
 select * into o from public.customer_orders where id=p_order and payment_method='manual_transfer' for update;
 if not found then raise exception 'order_unavailable' using errcode='42501';end if;
 select * into strict t from public.order_transfers where order_id=o.id for update;
 if t.status not in ('submitted','verified') or p_path is null or t.receipt_path is distinct from p_path or not exists(select 1 from storage.objects s where s.bucket_id='payment-receipts' and s.name=p_path) then raise exception 'receipt_changed' using errcode='22023';end if;
 select * into prior from overback_private.receipt_verification_hashes where order_id=o.id;
 if found then
  if prior.receipt_path is distinct from p_path or prior.sha256 is distinct from p_hash then raise exception 'receipt_hash_conflict' using errcode='22023';end if;
 else
  begin insert into overback_private.receipt_verification_hashes(order_id,receipt_path,sha256,reviewed_by) values(o.id,p_path,p_hash,auth.uid());
  exception when unique_violation then raise exception 'duplicate_receipt_image' using errcode='22023';end;
 end if;
 result:=overback_private.review_transfer(p_order,'verify',p_reference,p_amount,p_note);
 if result is distinct from 'verified' then raise exception 'verification_failed' using errcode='22023';end if;
 return result;
end $fn$;
create function public.overback_verify_transfer_with_hash(p_order uuid,p_path text,p_hash text,p_reference text,p_amount text,p_note text)
returns text language sql volatile security invoker set search_path='' as $fn$ select overback_private.verify_transfer_with_hash(p_order,p_path,p_hash,p_reference,p_amount,p_note) $fn$;
revoke all on function overback_private.verify_transfer_with_hash(uuid,text,text,text,text,text),public.overback_verify_transfer_with_hash(uuid,text,text,text,text,text) from public,anon,authenticated;
grant execute on function overback_private.verify_transfer_with_hash(uuid,text,text,text,text,text),public.overback_verify_transfer_with_hash(uuid,text,text,text,text,text) to authenticated;
