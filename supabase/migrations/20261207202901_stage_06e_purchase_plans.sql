-- Purchase planning only. No receipt, stock, payable or payment is posted.
create table overback_private.purchase_plans(
 id uuid primary key,supplier_id uuid not null references public.inventory_suppliers(id) on delete restrict,
 note text not null check(char_length(note)<=500),status text not null default 'draft' check(status in ('draft','approved','cancelled')),
 created_by uuid not null,created_at timestamptz not null default now(),decided_by uuid,decided_at timestamptz,
 decision_note text, payload jsonb not null,
 check((status='draft' and decided_by is null and decided_at is null and decision_note is null) or
 (status<>'draft' and decided_by is not null and decided_at is not null and char_length(decision_note) between 3 and 500))
);
create table overback_private.purchase_plan_lines(
 plan_id uuid not null references overback_private.purchase_plans(id) on delete restrict,
 variant_id uuid not null references public.catalog_variants(id) on delete restrict,
 quantity integer not null check(quantity between 1 and 1000000),
 unit_cost_yer numeric(16,4) not null check(unit_cost_yer>0),
 primary key(plan_id,variant_id)
);
alter table overback_private.purchase_plans enable row level security;
alter table overback_private.purchase_plan_lines enable row level security;
revoke all on overback_private.purchase_plans,overback_private.purchase_plan_lines from public,anon,authenticated;
create index purchase_plan_created_idx on overback_private.purchase_plans(created_at desc,id desc);
create function overback_private.purchase_plan_create(p_id uuid,p_supplier uuid,p_note text,p_lines jsonb)
returns uuid language plpgsql security definer set search_path='' as $fn$
declare actor uuid:=auth.uid(); prior overback_private.purchase_plans%rowtype; item jsonb; v uuid; qty integer; cost numeric;
begin
 if not overback_private.inventory_manager() then raise exception 'inventory_access_denied' using errcode='42501';end if;
 if p_id is null or p_supplier is null or p_note is null or char_length(p_note)>500 or jsonb_typeof(p_lines) is distinct from 'array' or octet_length(p_lines::text)>40000 then raise exception 'invalid_plan' using errcode='22023';end if;
 if jsonb_array_length(p_lines) not between 1 and 50 then raise exception 'invalid_plan_lines' using errcode='22023';end if;
 perform pg_advisory_xact_lock(hashtextextended('purchase_plan:'||p_id::text,0));
 select * into prior from overback_private.purchase_plans where id=p_id;
 if found then
  if prior.created_by<>actor or prior.supplier_id<>p_supplier or prior.note<>btrim(p_note) or prior.payload<>p_lines then raise exception 'plan_request_conflict' using errcode='22023';end if;
  return p_id;
 end if;
 perform 1 from public.inventory_suppliers where id=p_supplier and active for share;
 if not found then raise exception 'supplier_unavailable' using errcode='22023';end if;
 insert into overback_private.purchase_plans(id,supplier_id,note,created_by,payload) values(p_id,p_supplier,btrim(p_note),actor,p_lines);
 for item in select value from jsonb_array_elements(p_lines) order by value->>'variant_id' loop
  if jsonb_typeof(item) is distinct from 'object' or coalesce(item->>'quantity','') !~ '^[1-9][0-9]{0,6}$' or coalesce(item->>'unit_cost_yer','') !~ '^[0-9]{1,12}(\.[0-9]{1,4})?$' then raise exception 'invalid_plan_line' using errcode='22023';end if;
  v:=(item->>'variant_id')::uuid;qty:=(item->>'quantity')::integer;cost:=(item->>'unit_cost_yer')::numeric;
  if qty>1000000 or cost<=0 then raise exception 'invalid_plan_line' using errcode='22023';end if;
  perform 1 from public.catalog_variants where id=v for share;
  if not found then raise exception 'variant_unavailable' using errcode='22023';end if;
  insert into overback_private.purchase_plan_lines(plan_id,variant_id,quantity,unit_cost_yer) values(p_id,v,qty,cost);
 end loop;
 return p_id;
end $fn$;
create function overback_private.purchase_plan_decide(p_id uuid,p_decision text,p_note text)
returns text language plpgsql security definer set search_path='' as $fn$
declare actor uuid:=auth.uid(); prior overback_private.purchase_plans%rowtype;
begin
 if not overback_private.inventory_manager() or not exists(select 1 from public.staff_memberships where user_id=actor and active and role in ('owner','admin')) then raise exception 'purchase_approval_denied' using errcode='42501';end if;
 if p_id is null or p_decision is null or p_decision not in ('approved','cancelled') or coalesce(char_length(btrim(p_note)),0) not between 3 and 500 then raise exception 'invalid_decision' using errcode='22023';end if;
 select * into prior from overback_private.purchase_plans where id=p_id for update;
 if not found then raise exception 'plan_missing' using errcode='22023';end if;
 if prior.status=p_decision and prior.decided_by=actor and prior.decision_note=btrim(p_note) then return p_decision;end if;
 if prior.status<>'draft' then raise exception 'plan_not_draft' using errcode='40001';end if;
 if p_decision='approved' then
  perform 1 from public.inventory_suppliers where id=prior.supplier_id and active for share;
  if not found then raise exception 'supplier_unavailable' using errcode='22023';end if;
 end if;
 update overback_private.purchase_plans set status=p_decision,decided_by=actor,decided_at=now(),decision_note=btrim(p_note) where id=p_id;
 return p_decision;
end $fn$;
create function overback_private.purchase_plan_page(p_page integer)
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
declare result jsonb;
begin
 if not overback_private.inventory_manager() then raise exception 'inventory_access_denied' using errcode='42501';end if;
 if p_page is null or p_page not between 0 and 10000 then raise exception 'invalid_page' using errcode='22023';end if;
 select coalesce(jsonb_agg(to_jsonb(q) order by q.created_at desc,q.id desc),'[]'::jsonb) into result from (
 select p.id,s.name_ar as supplier_name,p.status,p.note,p.created_at,
 (select sum(l.quantity*l.unit_cost_yer)::text from overback_private.purchase_plan_lines l where l.plan_id=p.id) as total_yer,
 (select jsonb_agg(jsonb_build_object('variant_id',l.variant_id,'sku',v.sku,'name_ar',v.name_ar,'quantity',l.quantity::text,'unit_cost_yer',l.unit_cost_yer::text) order by v.sku,v.id) from overback_private.purchase_plan_lines l join public.catalog_variants v on v.id=l.variant_id where l.plan_id=p.id) as lines
 from overback_private.purchase_plans p join public.inventory_suppliers s on s.id=p.supplier_id
 order by p.created_at desc,p.id desc limit 21 offset p_page*20
 )q;
 return result;
end $fn$;
create function public.overback_purchase_plan_create(p_id uuid,p_supplier uuid,p_note text,p_lines jsonb) returns uuid language sql security invoker set search_path='' as $fn$ select overback_private.purchase_plan_create(p_id,p_supplier,p_note,p_lines) $fn$;
create function public.overback_purchase_plan_decide(p_id uuid,p_decision text,p_note text) returns text language sql security invoker set search_path='' as $fn$ select overback_private.purchase_plan_decide(p_id,p_decision,p_note) $fn$;
create function public.overback_purchase_plan_page(p_page integer default 0) returns jsonb language sql stable security invoker set search_path='' as $fn$ select overback_private.purchase_plan_page(p_page) $fn$;
revoke all on function overback_private.purchase_plan_create(uuid,uuid,text,jsonb),overback_private.purchase_plan_decide(uuid,text,text),overback_private.purchase_plan_page(integer),public.overback_purchase_plan_create(uuid,uuid,text,jsonb),public.overback_purchase_plan_decide(uuid,text,text),public.overback_purchase_plan_page(integer) from public,anon,authenticated;
grant execute on function overback_private.purchase_plan_create(uuid,uuid,text,jsonb),overback_private.purchase_plan_decide(uuid,text,text),overback_private.purchase_plan_page(integer),public.overback_purchase_plan_create(uuid,uuid,text,jsonb),public.overback_purchase_plan_decide(uuid,text,text),public.overback_purchase_plan_page(integer) to authenticated;
