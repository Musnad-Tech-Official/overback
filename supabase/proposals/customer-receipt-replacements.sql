-- Bounded immutable receipt versions. Original object remains intact for audit and
-- for the existing expired-payment rejection guard. No storage update/delete grant.
create table overback_private.receipt_replacements(
 order_id uuid not null references public.order_transfers(order_id) on delete restrict,
 slot smallint not null check(slot between 1 and 3),
 operation uuid not null,
 created_at timestamptz not null default clock_timestamp(),
 primary key(order_id,slot),unique(order_id,operation)
);
alter table overback_private.receipt_replacements enable row level security;
revoke all on overback_private.receipt_replacements from public,anon,authenticated;
alter table public.order_transfers drop constraint order_transfers_check;
alter table public.order_transfers add constraint order_transfer_receipt_shape check(
 (receipt_path is null and submitted_at is null and customer_reference is null)
 or (receipt_path is not null and receipt_path ~ ('^'||order_id::text||'/(receipt|receipt-v[1-3])$') and submitted_at is not null and customer_reference is not null)
);
create function overback_private.latest_uploaded_receipt(p_order uuid)
returns text language sql stable security definer set search_path='' as $fn$
 select s.name from storage.objects s where s.bucket_id='payment-receipts' and (
 s.name=p_order::text||'/receipt' or exists(select 1 from overback_private.receipt_replacements r where r.order_id=p_order and s.name=r.order_id::text||'/receipt-v'||r.slot::text))
 order by case when s.name=p_order::text||'/receipt' then 0 else right(s.name,1)::integer end desc limit 1
$fn$;
revoke all on function overback_private.latest_uploaded_receipt(uuid) from public,anon,authenticated;
create function overback_private.receipt_draft(p_user uuid,p_order uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
declare latest text;n integer;t public.order_transfers%rowtype;
begin
 if auth.uid() is distinct from p_user or not overback_private.checkout_customer() then raise exception 'receipt_access_denied' using errcode='42501';end if;
 select x.* into t from public.order_transfers x join public.customer_orders o on o.id=x.order_id where x.order_id=p_order and o.customer_id=p_user and o.payment_method='manual_transfer';
 if not found then raise exception 'receipt_access_denied' using errcode='42501';end if;
 latest:=overback_private.latest_uploaded_receipt(p_order);
 select count(*) into n from overback_private.receipt_replacements where order_id=p_order;
 return jsonb_build_object('path',latest,'remaining',3-n,'status',t.status);
end $fn$;
create function overback_private.reserve_receipt_replacement(p_user uuid,p_order uuid,p_expected text,p_operation uuid)
returns text language plpgsql volatile security definer set search_path='' as $fn$
declare o public.customer_orders%rowtype;t public.order_transfers%rowtype;n integer;existing integer;latest text;
begin
 if auth.uid() is distinct from p_user or not overback_private.checkout_customer() then raise exception 'receipt_access_denied' using errcode='42501';end if;
 if p_operation is null or p_expected is null then raise exception 'invalid_replacement' using errcode='22023';end if;
 select * into o from public.customer_orders where id=p_order and customer_id=p_user and payment_method='manual_transfer' for update;
 if not found then raise exception 'receipt_access_denied' using errcode='42501';end if;
 select * into strict t from public.order_transfers where order_id=o.id for update;
 if o.status<>'pending_confirmation' or t.status<>'awaiting_proof' or t.proof_due_at<=clock_timestamp() then raise exception 'receipt_locked' using errcode='22023';end if;
 select slot into existing from overback_private.receipt_replacements where order_id=p_order and operation=p_operation;
 if found then return p_order::text||'/receipt-v'||existing::text;end if;
 -- Retain the original object; a replacement must not defeat legacy expiry protection.
 if not exists(select 1 from storage.objects s where s.bucket_id='payment-receipts' and s.name=p_order::text||'/receipt') then raise exception 'original_receipt_required' using errcode='22023';end if;
 latest:=overback_private.latest_uploaded_receipt(p_order);
 if latest is distinct from p_expected then raise exception 'receipt_changed' using errcode='22023';end if;
 select coalesce(max(slot),0) into n from overback_private.receipt_replacements where order_id=p_order;
 if n>=3 then raise exception 'receipt_replacement_limit' using errcode='22023';end if;
 insert into overback_private.receipt_replacements(order_id,slot,operation) values(p_order,n+1,p_operation);
 return p_order::text||'/receipt-v'||(n+1)::text;
end $fn$;
create function overback_private.receipt_replacement_upload(p_name text)
returns boolean language plpgsql volatile security definer set search_path='' as $fn$
declare o public.customer_orders%rowtype;t public.order_transfers%rowtype;target uuid;version integer;
begin
 if p_name is null or p_name !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/receipt-v[1-3]$' or not overback_private.checkout_customer() then return false;end if;
 target:=split_part(p_name,'/',1)::uuid;version:=right(p_name,1)::integer;
 select * into o from public.customer_orders where id=target and customer_id=auth.uid() and payment_method='manual_transfer' for update;
 if not found then return false;end if;
 select * into t from public.order_transfers where order_id=target for update;
 return found and o.status='pending_confirmation' and t.status='awaiting_proof' and t.proof_due_at>clock_timestamp() and exists(select 1 from overback_private.receipt_replacements r where r.order_id=target and r.slot=version);
end $fn$;
create function overback_private.receipt_replacement_read(p_name text)
returns boolean language sql stable security definer set search_path='' as $fn$
 select overback_private.checkout_customer() and exists(select 1 from overback_private.receipt_replacements r join public.customer_orders o on o.id=r.order_id where o.customer_id=auth.uid() and p_name=r.order_id::text||'/receipt-v'||r.slot::text)
$fn$;
revoke all on function overback_private.receipt_replacement_upload(text),overback_private.receipt_replacement_read(text) from public,anon,authenticated;
grant execute on function overback_private.receipt_replacement_upload(text),overback_private.receipt_replacement_read(text) to authenticated;
create policy payment_receipt_replacement_upload on storage.objects for insert to authenticated with check(bucket_id='payment-receipts' and overback_private.receipt_replacement_upload(name));
create policy payment_receipt_replacement_read on storage.objects for select to authenticated using(bucket_id='payment-receipts' and overback_private.receipt_replacement_read(name));

create function overback_private.submit_transfer_receipt(p_user uuid,p_order uuid,p_reference text,p_path text)
returns text language plpgsql volatile security definer set search_path='' as $fn$
declare o public.customer_orders%rowtype;t public.order_transfers%rowtype;ref text:=btrim(p_reference);latest text;
begin
 if auth.uid() is distinct from p_user or not overback_private.checkout_customer() then raise exception 'checkout_access_denied' using errcode='42501';end if;
 if ref is null or char_length(ref) not between 1 and 120 or p_path is null then raise exception 'invalid_reference' using errcode='22023';end if;
 select * into o from public.customer_orders where id=p_order and customer_id=p_user and payment_method='manual_transfer' for update;
 if not found then raise exception 'order_unavailable' using errcode='42501';end if;
 select * into strict t from public.order_transfers where order_id=o.id for update;
 if t.status='submitted' and t.customer_reference=ref and t.receipt_path=p_path then return 'submitted';end if;
 if o.status<>'pending_confirmation' or t.status<>'awaiting_proof' then raise exception 'invalid_transfer_state' using errcode='22023';end if;
 latest:=overback_private.latest_uploaded_receipt(p_order);
 if latest is null then raise exception 'receipt_missing' using errcode='22023';end if;
 if latest is distinct from p_path then raise exception 'receipt_changed_or_missing' using errcode='22023';end if;
 update public.order_transfers set status='submitted',receipt_path=latest,customer_reference=ref,submitted_at=clock_timestamp() where order_id=o.id;
 return 'submitted';
end $fn$;
-- Old clients may send the original only if it remains the latest uploaded object.
create or replace function overback_private.submit_transfer(p_order uuid,p_reference text)
returns text language sql volatile security definer set search_path='' as $fn$
 select overback_private.submit_transfer_receipt(auth.uid(),p_order,p_reference,p_order::text||'/receipt')
$fn$;
create function public.overback_receipt_draft(p_user uuid,p_order uuid) returns jsonb language sql stable security invoker set search_path='' as $fn$ select overback_private.receipt_draft(p_user,p_order) $fn$;
create function public.overback_reserve_receipt_replacement(p_user uuid,p_order uuid,p_expected text,p_operation uuid) returns text language sql volatile security invoker set search_path='' as $fn$ select overback_private.reserve_receipt_replacement(p_user,p_order,p_expected,p_operation) $fn$;
create function public.overback_submit_transfer_receipt(p_user uuid,p_order uuid,p_reference text,p_path text) returns text language sql volatile security invoker set search_path='' as $fn$ select overback_private.submit_transfer_receipt(p_user,p_order,p_reference,p_path) $fn$;
revoke all on function overback_private.receipt_draft(uuid,uuid),overback_private.reserve_receipt_replacement(uuid,uuid,text,uuid),overback_private.submit_transfer_receipt(uuid,uuid,text,text),public.overback_receipt_draft(uuid,uuid),public.overback_reserve_receipt_replacement(uuid,uuid,text,uuid),public.overback_submit_transfer_receipt(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function overback_private.receipt_draft(uuid,uuid),overback_private.reserve_receipt_replacement(uuid,uuid,text,uuid),overback_private.submit_transfer_receipt(uuid,uuid,text,text),public.overback_receipt_draft(uuid,uuid),public.overback_reserve_receipt_replacement(uuid,uuid,text,uuid),public.overback_submit_transfer_receipt(uuid,uuid,text,text) to authenticated;
