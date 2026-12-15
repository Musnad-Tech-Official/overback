-- Append-only revisions to future receiving costs. Previously posted receipts remain immutable.
create table overback_private.purchase_plan_cost_revisions(
 id uuid primary key,version bigint generated always as identity unique,
 plan_id uuid not null,variant_id uuid not null,
 prior_revision uuid references overback_private.purchase_plan_cost_revisions(id) on delete restrict,
 old_cost numeric(16,4) not null check(old_cost>0),new_cost numeric(16,4) not null check(new_cost>0 and old_cost<>new_cost),
 note text not null check(char_length(btrim(note)) between 3 and 500),
 actor_id uuid not null,created_at timestamptz not null default clock_timestamp(),
 foreign key(plan_id,variant_id) references overback_private.purchase_plan_lines(plan_id,variant_id) on delete restrict
);
alter table overback_private.purchase_plan_cost_revisions enable row level security;
revoke all on overback_private.purchase_plan_cost_revisions from public,anon,authenticated;
create index purchase_plan_cost_latest_idx on overback_private.purchase_plan_cost_revisions(plan_id,variant_id,version desc);
create function overback_private.revise_purchase_plan_cost(p_id uuid,p_plan uuid,p_variant uuid,p_expected uuid,p_cost text,p_note text)
returns uuid language plpgsql security definer set search_path='' as $fn$
declare actor uuid:=auth.uid(); plan overback_private.purchase_plans%rowtype; prior overback_private.purchase_plan_cost_revisions%rowtype; old numeric; cost numeric; planned bigint; received bigint; rev uuid;
begin
 if not overback_private.inventory_manager() or not exists(select 1 from public.staff_memberships where user_id=actor and active and role in ('owner','admin')) then raise exception 'purchase_revision_denied' using errcode='42501';end if;
 if p_id is null or p_plan is null or p_variant is null or coalesce(p_cost,'') !~ '^[0-9]{1,12}(\.[0-9]{1,4})?$' or coalesce(char_length(btrim(p_note)),0) not between 3 and 500 then raise exception 'invalid_cost_revision' using errcode='22023';end if;
 cost:=p_cost::numeric;
 if cost<=0 then raise exception 'invalid_cost_revision' using errcode='22023';end if;
 perform pg_advisory_xact_lock(994116);
 select * into plan from overback_private.purchase_plans where id=p_plan for update;
 if not found or plan.status<>'approved' then raise exception 'plan_not_approved' using errcode='22023';end if;
 select * into prior from overback_private.purchase_plan_cost_revisions where id=p_id;
 if found then
  if prior.plan_id<>p_plan or prior.variant_id<>p_variant or prior.actor_id<>actor or prior.prior_revision is distinct from p_expected or prior.new_cost<>cost or prior.note<>btrim(p_note) then raise exception 'cost_revision_conflict' using errcode='22023';end if;
  return p_id;
 end if;
 if exists(select 1 from overback_private.purchase_plan_closures where plan_id=p_plan) then raise exception 'plan_closed' using errcode='40001';end if;
 select unit_cost_yer,quantity into old,planned from overback_private.purchase_plan_lines where plan_id=p_plan and variant_id=p_variant;
 if not found then raise exception 'unplanned_variant' using errcode='22023';end if;
 select coalesce(sum(il.received_quantity),0) into received from overback_private.purchase_plan_receipts r join public.inventory_lots il on il.receipt_id=r.receipt_id where r.plan_id=p_plan and il.variant_id=p_variant;
 if received>=planned then raise exception 'line_fully_received' using errcode='40001';end if;
 select coalesce(r.new_cost,old),r.id into old,rev from (select 1) anchor left join lateral (select id,new_cost from overback_private.purchase_plan_cost_revisions where plan_id=p_plan and variant_id=p_variant order by version desc limit 1) r on true;
 if rev is distinct from p_expected then raise exception 'purchase_cost_changed' using errcode='40001';end if;
 if old=cost then raise exception 'unchanged_cost' using errcode='22023';end if;
 insert into overback_private.purchase_plan_cost_revisions(id,plan_id,variant_id,prior_revision,old_cost,new_cost,note,actor_id) values(p_id,p_plan,p_variant,rev,old,cost,btrim(p_note),actor);
 return p_id;
end $fn$;
create function public.overback_revise_purchase_plan_cost(p_id uuid,p_plan uuid,p_variant uuid,p_expected uuid,p_cost text,p_note text)
returns uuid language sql security invoker set search_path='' as $fn$ select overback_private.revise_purchase_plan_cost(p_id,p_plan,p_variant,p_expected,p_cost,p_note) $fn$;
revoke all on function overback_private.revise_purchase_plan_cost(uuid,uuid,uuid,uuid,text,text),public.overback_revise_purchase_plan_cost(uuid,uuid,uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function overback_private.revise_purchase_plan_cost(uuid,uuid,uuid,uuid,text,text),public.overback_revise_purchase_plan_cost(uuid,uuid,uuid,uuid,text,text) to authenticated;
create or replace function overback_private.receive_purchase_plan(p_plan uuid,p_request uuid,p_reference text,p_lines jsonb)
returns uuid language plpgsql security definer set search_path='' as $fn$
declare actor uuid:=auth.uid(); plan overback_private.purchase_plans%rowtype; prior overback_private.purchase_plan_receipts%rowtype;
 item jsonb; v uuid; qty integer; cost numeric; revision uuid; planned bigint; already bigint; requested bigint; payload jsonb; normalized jsonb:='[]'::jsonb; receipt uuid;
begin
 if not overback_private.inventory_manager() then raise exception 'inventory_access_denied' using errcode='42501';end if;
 if p_plan is null or p_request is null or coalesce(char_length(btrim(p_reference)),0) not between 1 and 120 or jsonb_typeof(p_lines) is distinct from 'array' or octet_length(p_lines::text)>40000 then raise exception 'invalid_plan_receipt' using errcode='22023';end if;
 if jsonb_array_length(p_lines) not between 1 and 50 then raise exception 'invalid_plan_receipt' using errcode='22023';end if;
 payload:=jsonb_build_object('reference',btrim(p_reference),'lines',p_lines);
 -- Same global accounting lock used by the existing inventory request trigger.
 perform pg_advisory_xact_lock(994116);
 perform pg_advisory_xact_lock(hashtextextended('purchase_plan_receipt:'||p_request::text,0));
 select * into prior from overback_private.purchase_plan_receipts where request_id=p_request;
 if found then
  if prior.plan_id<>p_plan or prior.actor_id<>actor or prior.payload<>payload then raise exception 'plan_receipt_conflict' using errcode='22023';end if;
  return prior.receipt_id;
 end if;
 select * into plan from overback_private.purchase_plans where id=p_plan for update;
 if not found or plan.status<>'approved' then raise exception 'plan_not_approved' using errcode='22023';end if;
 if exists(select 1 from overback_private.purchase_plan_closures where plan_id=p_plan) then raise exception 'purchase_plan_closed' using errcode='40001';end if;
 if exists(select 1 from overback_private.inventory_requests where request_id=p_request) then raise exception 'receipt_request_already_used' using errcode='22023';end if;
 for item in select value from jsonb_array_elements(p_lines) loop
  if jsonb_typeof(item) is distinct from 'object' or coalesce(item->>'quantity','') !~ '^[1-9][0-9]{0,6}$' or coalesce(char_length(btrim(item->>'lot_code')),0) not between 1 and 100 then raise exception 'invalid_plan_receipt_line' using errcode='22023';end if;
  v:=(item->>'variant_id')::uuid;qty:=(item->>'quantity')::integer;
  if qty>1000000 then raise exception 'invalid_plan_receipt_line' using errcode='22023';end if;
  select l.unit_cost_yer,l.quantity into cost,planned from overback_private.purchase_plan_lines l where l.plan_id=p_plan and l.variant_id=v;
  if not found then raise exception 'unplanned_variant' using errcode='22023';end if;
 select coalesce(r.new_cost,cost),r.id into cost,revision from (select 1) anchor left join lateral (select id,new_cost from overback_private.purchase_plan_cost_revisions where plan_id=p_plan and variant_id=v order by version desc limit 1) r on true;
 if nullif(item->>'cost_revision','')::uuid is distinct from revision then raise exception 'purchase_cost_changed' using errcode='40001';end if;
  select coalesce(sum(l.received_quantity),0) into already from overback_private.purchase_plan_receipts r join public.inventory_lots l on l.receipt_id=r.receipt_id where r.plan_id=p_plan and l.variant_id=v;
  select sum((x->>'quantity')::bigint) into requested from jsonb_array_elements(p_lines) x where (x->>'variant_id')::uuid=v;
  if already+requested>planned then raise exception 'purchase_plan_overreceipt' using errcode='40001';end if;
  normalized:=normalized||jsonb_build_array(jsonb_build_object('variant_id',v,'quantity',qty::text,'lot_code',btrim(item->>'lot_code'),'unit_cost_yer',cost::text,'expires_on',nullif(item->>'expires_on','')));
 end loop;
 -- Use the existing receive RPC. Its idempotency, quantity/value updates, locks and accounting trigger remain authoritative.
 receipt:=(public.overback_post_inventory('receive',p_request,jsonb_build_object('supplier_id',plan.supplier_id,'supplier_reference',btrim(p_reference),'lines',normalized,'purchase_plan_id',p_plan))->>'receipt_id')::uuid;
 if receipt is null then raise exception 'missing_receipt' using errcode='23514';end if;
 insert into overback_private.purchase_plan_receipts(request_id,plan_id,receipt_id,actor_id,payload) values(p_request,p_plan,receipt,actor,payload);
 return receipt;
end $fn$;
create or replace function overback_private.purchase_plan_page(p_page integer)
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
declare result jsonb;
begin
 if not overback_private.inventory_manager() then raise exception 'inventory_access_denied' using errcode='42501';end if;
 if p_page is null or p_page not between 0 and 10000 then raise exception 'invalid_page' using errcode='22023';end if;
 select coalesce(jsonb_agg(to_jsonb(q) order by q.created_at desc,q.id desc),'[]'::jsonb) into result from (
 select p.id,s.name_ar as supplier_name,p.status,p.note,p.created_at,
 c.closed_at,c.note as closure_note,
 (select count(*)::text from overback_private.purchase_plan_receipts pr where pr.plan_id=p.id) as receipt_count,
 (select sum(l.quantity*l.unit_cost_yer)::text from overback_private.purchase_plan_lines l where l.plan_id=p.id) as total_yer,
 (select jsonb_agg(jsonb_build_object('variant_id',l.variant_id,'sku',v.sku,'name_ar',v.name_ar,'quantity',l.quantity::text,'unit_cost_yer',l.unit_cost_yer::text,'effective_unit_cost_yer',coalesce(cr.new_cost,l.unit_cost_yer)::text,'cost_revision',cr.id,'cost_revision_note',cr.note,'received_quantity',coalesce((select sum(il.received_quantity) from overback_private.purchase_plan_receipts pr join public.inventory_lots il on il.receipt_id=pr.receipt_id where pr.plan_id=p.id and il.variant_id=l.variant_id),0)::text) order by v.sku,v.id) from overback_private.purchase_plan_lines l join public.catalog_variants v on v.id=l.variant_id left join lateral (select id,new_cost,note from overback_private.purchase_plan_cost_revisions cr where cr.plan_id=l.plan_id and cr.variant_id=l.variant_id order by version desc limit 1) cr on true where l.plan_id=p.id) as lines
 from overback_private.purchase_plans p join public.inventory_suppliers s on s.id=p.supplier_id left join overback_private.purchase_plan_closures c on c.plan_id=p.id
 order by p.created_at desc,p.id desc limit 21 offset p_page*20
 )q;
 return result;
end $fn$;
