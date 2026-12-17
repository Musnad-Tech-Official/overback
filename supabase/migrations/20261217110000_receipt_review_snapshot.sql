-- One read per queue page. Include original receipts explicitly so a missing
-- row or a concurrent change cannot be mistaken for "no correction".
create function overback_private.review_proofs(p_orders uuid[])
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
begin
 if not overback_private.payment_manager() then
  raise exception 'payment_access_denied' using errcode='42501';
 end if;
 if p_orders is null or cardinality(p_orders) not between 1 and 30 then
  raise exception 'invalid_review_page' using errcode='22023';
 end if;
 return (select coalesce(jsonb_object_agg(t.order_id,jsonb_build_object(
   'path', t.receipt_path,
   'state', case when t.status='awaiting_proof' then 'awaiting'
                 when c.order_id is null then 'original'
                 when c.completed_at is null then 'pending' else 'corrected' end,
   'note', c.note, 'due_at', c.due_at
 )), '{}'::jsonb)
 from public.order_transfers t
 left join overback_private.transfer_corrections c on c.order_id=t.order_id
 where t.order_id=any(p_orders) and t.status in ('awaiting_proof','submitted'));
end $fn$;

-- Keep the original business checks, posting and inventory release in one
-- implementation. Old callers can still reject an uncorrected transfer.
alter function overback_private.review_transfer(uuid,text,text,text,text) rename to apply_transfer_review;
revoke all on function overback_private.apply_transfer_review(uuid,text,text,text,text) from public,anon,authenticated;

create function overback_private.reject_reviewed_transfer(p_order uuid,p_path text,p_state text,p_note text)
returns text language plpgsql volatile security definer set search_path='' as $fn$
declare proof jsonb;
begin
 if not overback_private.payment_manager() then
  raise exception 'payment_access_denied' using errcode='42501';
 end if;
 -- Follow the accounting lock order. Both a request and a resubmission
 -- must wait for the same order row before changing the reviewed proof.
 perform pg_advisory_xact_lock(994116);
 perform 1 from public.customer_orders where id=p_order and payment_method='manual_transfer' for update;
 if not found then raise exception 'order_unavailable' using errcode='42501';end if;
 perform 1 from public.order_transfers where order_id=p_order for update;
 proof:=overback_private.review_proofs(array[p_order])->(p_order::text);
 if proof is null then
  -- Preserve idempotent rejection and the existing terminal-state errors.
  return overback_private.apply_transfer_review(p_order,'reject',null,null,p_note);
 end if;
 if p_state is null then
  if proof->>'state' not in ('original','awaiting') then
   raise exception 'receipt_changed' using errcode='22023';
  end if;
 elsif proof->>'state' is distinct from p_state or proof->>'path' is distinct from p_path then
  raise exception 'receipt_changed' using errcode='22023';
 end if;
 return overback_private.apply_transfer_review(p_order,'reject',null,null,p_note);
end $fn$;

create function overback_private.review_transfer(p_order uuid,p_action text,p_reference text,p_amount text,p_note text)
returns text language plpgsql volatile security definer set search_path='' as $fn$
begin
 if p_action='reject' then
  return overback_private.reject_reviewed_transfer(p_order,null,null,p_note);
 end if;
 return overback_private.apply_transfer_review(p_order,p_action,p_reference,p_amount,p_note);
end $fn$;
create function public.overback_review_proofs(p_orders uuid[])
returns jsonb language sql stable security invoker set search_path='' as $fn$
 select overback_private.review_proofs(p_orders)
$fn$;
create function public.overback_reject_reviewed_transfer(p_order uuid,p_path text,p_state text,p_note text)
returns text language sql volatile security invoker set search_path='' as $fn$
 select overback_private.reject_reviewed_transfer(p_order,p_path,coalesce(p_state,''),p_note)
$fn$;
revoke all on function overback_private.review_transfer(uuid,text,text,text,text),
 overback_private.review_proofs(uuid[]),public.overback_review_proofs(uuid[]),
 overback_private.reject_reviewed_transfer(uuid,text,text,text),public.overback_reject_reviewed_transfer(uuid,text,text,text)
 from public,anon,authenticated;
grant execute on function overback_private.review_transfer(uuid,text,text,text,text),
 overback_private.review_proofs(uuid[]),public.overback_review_proofs(uuid[]),
 overback_private.reject_reviewed_transfer(uuid,text,text,text),public.overback_reject_reviewed_transfer(uuid,text,text,text)
 to authenticated;
