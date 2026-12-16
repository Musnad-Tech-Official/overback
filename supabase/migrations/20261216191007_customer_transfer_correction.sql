-- Candidate: request a corrected proof BEFORE terminal rejection. Never reopen a cancelled order.
-- Keep the submitted state and original immutable receipt; hold allocation and accounting unchanged.
create table overback_private.transfer_corrections(
 order_id uuid primary key references public.order_transfers(order_id) on delete restrict,
 old_path text not null, old_reference text not null, note text not null check(char_length(note) between 3 and 500),
 requested_by uuid not null, requested_at timestamptz not null default clock_timestamp(),due_at timestamptz not null,
 completed_at timestamptz,new_path text, check((completed_at is null)=(new_path is null))
);
alter table overback_private.transfer_corrections enable row level security;
revoke all on overback_private.transfer_corrections from public,anon,authenticated;
create function overback_private.request_transfer_correction(p_order uuid,p_note text)
returns boolean language plpgsql volatile security definer set search_path='' as $fn$
declare o public.customer_orders%rowtype;t public.order_transfers%rowtype;why text:=btrim(p_note);
begin
 if not overback_private.payment_manager() then raise exception 'payment_access_denied' using errcode='42501';end if;
 if why is null or char_length(why) not between 3 and 500 then raise exception 'invalid_review' using errcode='22023';end if;
 perform pg_advisory_xact_lock(994116);
 select * into o from public.customer_orders where id=p_order and payment_method='manual_transfer' for update;
 if not found then raise exception 'order_unavailable' using errcode='42501';end if;
 select * into strict t from public.order_transfers where order_id=o.id for update;
 if o.status<>'pending_confirmation' or t.status<>'submitted' or t.receipt_path is null or t.verified_reference is not null or (select count(*) from overback_private.receipt_replacements where order_id=o.id)>=3 then raise exception 'correction_unavailable' using errcode='22023';end if;
 insert into overback_private.transfer_corrections(order_id,old_path,old_reference,note,requested_by,due_at) values(o.id,t.receipt_path,t.customer_reference,why,auth.uid(),clock_timestamp()+interval '24 hours');
 return true;
end $fn$;
create function overback_private.transfer_correction_status(p_order uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
begin
 if not overback_private.checkout_customer() or not exists(select 1 from public.customer_orders o where o.id=p_order and o.customer_id=auth.uid()) and not overback_private.payment_manager() then raise exception 'payment_access_denied' using errcode='42501';end if;
 return (select jsonb_build_object('note',c.note,'due_at',c.due_at,'old_path',c.old_path,'latest_path',overback_private.latest_uploaded_receipt(p_order),'completed',c.completed_at is not null,'remaining',3-(select count(*) from overback_private.receipt_replacements where order_id=p_order)) from overback_private.transfer_corrections c where order_id=p_order);
end $fn$;
create function overback_private.reserve_corrected_receipt(p_order uuid,p_operation uuid)
returns text language plpgsql volatile security definer set search_path='' as $fn$
declare o public.customer_orders%rowtype;t public.order_transfers%rowtype;c overback_private.transfer_corrections%rowtype;n integer;
begin
 if not overback_private.checkout_customer() or p_operation is null then raise exception 'receipt_access_denied' using errcode='42501';end if;
 select * into o from public.customer_orders where id=p_order and customer_id=auth.uid() for update;
 if not found then raise exception 'receipt_access_denied' using errcode='42501';end if;
 select * into strict t from public.order_transfers where order_id=o.id for update;
 select * into c from overback_private.transfer_corrections where order_id=o.id for update;
 if not found or o.status<>'pending_confirmation' or t.status<>'submitted' or c.completed_at is not null or c.due_at<=clock_timestamp() then raise exception 'correction_unavailable' using errcode='22023';end if;
 select slot into n from overback_private.receipt_replacements where order_id=o.id and operation=p_operation;
 if found then return o.id::text||'/receipt-v'||n::text;end if;
 if overback_private.latest_uploaded_receipt(o.id) is distinct from c.old_path then raise exception 'corrected_image_already_uploaded' using errcode='22023';end if;
 select coalesce(max(slot),0) into n from overback_private.receipt_replacements where order_id=o.id;
 if n>=3 then raise exception 'receipt_replacement_limit' using errcode='22023';end if;
 insert into overback_private.receipt_replacements(order_id,slot,operation) values(o.id,n+1,p_operation);
 return o.id::text||'/receipt-v'||(n+1)::text;
end $fn$;
create function overback_private.corrected_receipt_upload(p_name text)
returns boolean language plpgsql volatile security definer set search_path='' as $fn$
declare target uuid;slot_number integer;o public.customer_orders%rowtype;t public.order_transfers%rowtype;
begin
 if not overback_private.checkout_customer() or p_name is null or p_name !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/receipt-v[1-3]$' then return false;end if;
 target:=split_part(p_name,'/',1)::uuid;slot_number:=right(p_name,1)::integer;
 select * into o from public.customer_orders where id=target and customer_id=auth.uid() for update;
 if not found then return false;end if;
 select * into t from public.order_transfers where order_id=target for update;
 return found and o.status='pending_confirmation' and t.status='submitted' and exists(select 1 from overback_private.transfer_corrections c join overback_private.receipt_replacements r on r.order_id=c.order_id where c.order_id=target and c.completed_at is null and c.due_at>clock_timestamp() and r.slot=slot_number and r.created_at>=c.requested_at);
end $fn$;
create policy corrected_receipt_upload on storage.objects for insert to authenticated with check(bucket_id='payment-receipts' and overback_private.corrected_receipt_upload(name));
create function overback_private.submit_corrected_receipt(p_order uuid,p_reference text,p_path text)
returns boolean language plpgsql volatile security definer set search_path='' as $fn$
declare o public.customer_orders%rowtype;t public.order_transfers%rowtype;c overback_private.transfer_corrections%rowtype;ref text:=btrim(p_reference);
begin
 if not overback_private.checkout_customer() then raise exception 'receipt_access_denied' using errcode='42501';end if;
 select * into o from public.customer_orders where id=p_order and customer_id=auth.uid() for update;
 if not found then raise exception 'receipt_access_denied' using errcode='42501';end if;
 select * into strict t from public.order_transfers where order_id=o.id for update;
 select * into c from overback_private.transfer_corrections where order_id=o.id for update;
 if not found or ref is null or char_length(ref) not between 1 and 120 then raise exception 'correction_unavailable' using errcode='22023';end if;
 if c.completed_at is not null and c.new_path=p_path and t.customer_reference=ref then return true;end if;
 if o.status<>'pending_confirmation' or t.status<>'submitted' or c.completed_at is not null or c.due_at<=clock_timestamp() or p_path is null or p_path=c.old_path or p_path is distinct from overback_private.latest_uploaded_receipt(o.id) or not exists(select 1 from overback_private.receipt_replacements r where r.order_id=o.id and r.created_at>=c.requested_at and p_path=o.id::text||'/receipt-v'||r.slot::text) then raise exception 'correction_unavailable' using errcode='22023';end if;
 update public.order_transfers set receipt_path=p_path,customer_reference=ref,submitted_at=clock_timestamp() where order_id=o.id;
 update overback_private.transfer_corrections set completed_at=clock_timestamp(),new_path=p_path where order_id=o.id;
 return true;
end $fn$;
-- Never accept a verification while the reviewer requested a new proof.
create function overback_private.block_unresolved_transfer_correction()
returns trigger language plpgsql security definer set search_path='' as $fn$
begin
 if new.status='verified' and old.status is distinct from new.status and exists(select 1 from overback_private.transfer_corrections c where c.order_id=new.order_id and c.completed_at is null) then raise exception 'correction_pending' using errcode='22023';end if;
 return new;
end $fn$;
create trigger block_unresolved_transfer_correction before update on public.order_transfers for each row execute function overback_private.block_unresolved_transfer_correction();
create function public.overback_request_transfer_correction(p_order uuid,p_note text) returns boolean language sql volatile security invoker set search_path='' as $fn$ select overback_private.request_transfer_correction(p_order,p_note) $fn$;
create function public.overback_transfer_correction_status(p_order uuid) returns jsonb language sql stable security invoker set search_path='' as $fn$ select overback_private.transfer_correction_status(p_order) $fn$;
create function public.overback_reserve_corrected_receipt(p_order uuid,p_operation uuid) returns text language sql volatile security invoker set search_path='' as $fn$ select overback_private.reserve_corrected_receipt(p_order,p_operation) $fn$;
create function public.overback_submit_corrected_receipt(p_order uuid,p_reference text,p_path text) returns boolean language sql volatile security invoker set search_path='' as $fn$ select overback_private.submit_corrected_receipt(p_order,p_reference,p_path) $fn$;
revoke all on function overback_private.request_transfer_correction(uuid,text),overback_private.transfer_correction_status(uuid),overback_private.reserve_corrected_receipt(uuid,uuid),overback_private.corrected_receipt_upload(text),overback_private.submit_corrected_receipt(uuid,text,text),overback_private.block_unresolved_transfer_correction(),public.overback_request_transfer_correction(uuid,text),public.overback_transfer_correction_status(uuid),public.overback_reserve_corrected_receipt(uuid,uuid),public.overback_submit_corrected_receipt(uuid,text,text) from public,anon,authenticated;
grant execute on function overback_private.request_transfer_correction(uuid,text),overback_private.transfer_correction_status(uuid),overback_private.reserve_corrected_receipt(uuid,uuid),overback_private.corrected_receipt_upload(text),overback_private.submit_corrected_receipt(uuid,text,text),public.overback_request_transfer_correction(uuid,text),public.overback_transfer_correction_status(uuid),public.overback_reserve_corrected_receipt(uuid,uuid),public.overback_submit_corrected_receipt(uuid,text,text) to authenticated;
