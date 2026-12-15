-- Read-only purchase plan audit, bounded pages. No new posting or data access grants.
create index purchase_plan_receipts_history_idx on overback_private.purchase_plan_receipts(plan_id,created_at desc,request_id desc);
create index purchase_plan_cost_history_idx on overback_private.purchase_plan_cost_revisions(plan_id,version desc);
create function overback_private.purchase_plan_history(p_plan uuid,p_receipt_page integer,p_revision_page integer)
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
declare p overback_private.purchase_plans%rowtype; result jsonb;
begin
 if not overback_private.inventory_manager() then raise exception 'inventory_access_denied' using errcode='42501';end if;
 if p_plan is null or p_receipt_page is null or p_receipt_page not between 0 and 10000 or p_revision_page is null or p_revision_page not between 0 and 10000 then raise exception 'invalid_history_page' using errcode='22023';end if;
 select * into p from overback_private.purchase_plans where id=p_plan;
 if not found then return null;end if;
 select jsonb_build_object(
 'id',p.id,'supplier_name',s.name_ar,'status',p.status,'note',p.note,'created_at',p.created_at,'created_by',p.created_by,
 'decided_at',p.decided_at,'decided_by',p.decided_by,'decision_note',p.decision_note,
 'closed_at',c.closed_at,'closed_by',c.closed_by,'closure_note',c.note,
 'original_total_yer',(select coalesce(sum(l.quantity*l.unit_cost_yer),0)::text from overback_private.purchase_plan_lines l where l.plan_id=p.id),
 'received_total_yer',(select coalesce(sum(r.total_yer),0)::text from overback_private.purchase_plan_receipts pr join public.purchase_receipts r on r.id=pr.receipt_id where pr.plan_id=p.id),
 'receipts',coalesce((select jsonb_agg(to_jsonb(q) order by q.linked_at desc,q.request_id desc) from (
 select pr.request_id,r.id as receipt_id,r.supplier_reference,r.received_at,pr.created_at as linked_at,r.total_yer::text,pr.actor_id,
 (select coalesce(sum(l.received_quantity),0)::text from public.inventory_lots l where l.receipt_id=r.id) as received_quantity
 from overback_private.purchase_plan_receipts pr join public.purchase_receipts r on r.id=pr.receipt_id
 where pr.plan_id=p.id order by pr.created_at desc,pr.request_id desc limit 21 offset p_receipt_page*20
 )q),'[]'::jsonb),
 'revisions',coalesce((select jsonb_agg(to_jsonb(q) order by q.version desc) from (
 select r.id,r.version,r.variant_id,v.sku,v.name_ar,r.prior_revision,r.old_cost::text,r.new_cost::text,r.note,r.actor_id,r.created_at
 from overback_private.purchase_plan_cost_revisions r join public.catalog_variants v on v.id=r.variant_id
 where r.plan_id=p.id order by r.version desc limit 21 offset p_revision_page*20
 )q),'[]'::jsonb)
 ) into result from public.inventory_suppliers s left join overback_private.purchase_plan_closures c on c.plan_id=p.id where s.id=p.supplier_id;
 return result;
end $fn$;
create function public.overback_purchase_plan_history(p_plan uuid,p_receipt_page integer default 0,p_revision_page integer default 0)
returns jsonb language sql stable security invoker set search_path='' as $fn$ select overback_private.purchase_plan_history(p_plan,p_receipt_page,p_revision_page) $fn$;
revoke all on function overback_private.purchase_plan_history(uuid,integer,integer),public.overback_purchase_plan_history(uuid,integer,integer) from public,anon,authenticated;
grant execute on function overback_private.purchase_plan_history(uuid,integer,integer),public.overback_purchase_plan_history(uuid,integer,integer) to authenticated;
