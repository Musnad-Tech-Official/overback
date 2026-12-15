-- One return per order remains enforced. A partial selection is immutable.
create table overback_private.partial_return_lines(
 return_id uuid not null references overback_private.customer_returns(id),variant_id uuid not null references public.catalog_variants(id),
 quantity integer not null check(quantity between 1 and 99),unit_display numeric(26,2) not null check(unit_display>0),
 product_name text not null,variant_name text not null,primary key(return_id,variant_id)
);
create table overback_private.partial_return_inspection_payloads(
 return_id uuid primary key references overback_private.return_inspections(return_id),lots jsonb not null
);
alter table overback_private.partial_return_lines enable row level security;
alter table overback_private.partial_return_inspection_payloads enable row level security;
revoke all on overback_private.partial_return_lines,overback_private.partial_return_inspection_payloads from public,anon,authenticated;
create trigger partial_return_lines_immutable before update or delete on overback_private.partial_return_lines for each row execute function overback_private.ledger_immutable();
create trigger partial_return_inspection_immutable before update or delete on overback_private.partial_return_inspection_payloads for each row execute function overback_private.ledger_immutable();

create or replace function overback_private.request_customer_return(p_id uuid,p_order uuid,p_reason text)
returns uuid language plpgsql volatile security definer set search_path='' as $fn$
declare o public.customer_orders%rowtype;r overback_private.customer_returns%rowtype;d overback_private.delivery_outcomes%rowtype;
 v record; item record; policies jsonb:='[]';include_delivery boolean:=true;why text:=btrim(p_reason);n integer:=0;
begin
 if not overback_private.checkout_customer() then raise exception 'return_access_denied' using errcode='42501';end if;
 if p_id is null or p_order is null or why is null or char_length(why) not between 3 and 500 then raise exception 'invalid_return' using errcode='22023';end if;
 perform overback_private.require_commercial_accounting();
 select * into o from public.customer_orders where id=p_order for update;
 if not found or (o.customer_id is distinct from auth.uid() and not overback_private.order_manager()) then raise exception 'return_access_denied' using errcode='42501';end if;
 select * into r from overback_private.customer_returns where order_id=p_order or id=p_id;
 if found then
  if r.id=p_id and r.order_id=p_order and r.requested_by=auth.uid() and r.reason=why and r.policy_snapshot->>'kind' is distinct from 'partial' then return r.id;end if;
  raise exception 'return_request_conflict' using errcode='22023';
 end if;
 if o.status<>'delivered' then raise exception 'return_requires_delivery' using errcode='22023';end if;
 select * into strict d from overback_private.delivery_outcomes where order_id=o.id and outcome='delivered';
 if not exists(select 1 from overback_private.ledger_journals where source_type='order_delivery' and source_id=o.id and reversal_of is null) then raise exception 'return_accounting_missing' using errcode='22023';end if;
 select * into strict v from overback_private.delivery_accounting_values(o.id);
 for item in
  select l.variant_id,l.quantity,p.id policy_id,p.allowed,p.days,p.refund_delivery
  from public.customer_order_lines l join public.catalog_variants cv on cv.id=l.variant_id
  join public.catalog_products cp on cp.id=cv.product_id
  left join lateral (select rp.* from overback_private.return_policies rp where rp.product_id=cp.id or rp.category_id=cp.category_id order by (rp.product_id is not null) desc limit 1) p on true
  where l.order_id=o.id order by l.variant_id
 loop
  if item.allowed is distinct from true or clock_timestamp()>d.created_at+make_interval(days=>item.days) then raise exception 'return_policy_ineligible' using errcode='22023';end if;
  n:=n+1;include_delivery:=include_delivery and item.refund_delivery;
  policies:=policies||jsonb_build_array(to_jsonb(item));
 end loop;
 if n=0 then raise exception 'return_empty_order' using errcode='22023';end if;
 -- Round product-only refund from the original displayed price; do not subtract
 -- today's FX or catalogue prices. Delivered revenue was rounded as a total.
 if not include_delivery and round((o.quote->>'products_display')::numeric*v.rate_value,6)<>v.products_value then raise exception 'return_rounding_requires_review' using errcode='22023';end if;
 insert into overback_private.customer_returns(id,order_id,requested_by,reason,currency_code,refund_amount,refund_yer,products_yer,delivery_yer,rate_id,rate,policy_snapshot)
 values(p_id,o.id,auth.uid(),why,o.currency_code,case when include_delivery then v.original_value else (o.quote->>'products_display')::numeric end,
 v.products_value+case when include_delivery then v.delivery_value else 0 end,v.products_value,case when include_delivery then v.delivery_value else 0 end,v.rate_key,v.rate_value,policies);
 return p_id;
end $fn$;
create or replace function overback_private.request_my_return(p_order uuid,p_reason text)
returns uuid language plpgsql volatile security definer set search_path='' as $fn$
declare prior overback_private.customer_returns%rowtype;why text:=btrim(p_reason);
begin
 if not overback_private.checkout_customer() then raise exception 'return_access_denied' using errcode='42501';end if;
 if p_order is null or why is null or char_length(why) not between 3 and 500 then raise exception 'invalid_return' using errcode='22023';end if;
 perform overback_private.require_commercial_accounting();
 if not exists(select 1 from public.customer_orders where id=p_order and customer_id=auth.uid() and status='delivered') then raise exception 'return_access_denied' using errcode='42501';end if;
 select * into prior from overback_private.customer_returns where order_id=p_order;
 if found then
  if prior.requested_by=auth.uid() and prior.reason=why and prior.policy_snapshot->>'kind' is distinct from 'partial' then return prior.id;end if;
  raise exception 'return_request_conflict' using errcode='22023';
 end if;
 return overback_private.request_customer_return(gen_random_uuid(),p_order,why);
end $fn$;
create or replace function overback_private.inspect_customer_return(p_id uuid,p_restock boolean,p_note text)
returns text language plpgsql volatile security definer set search_path='' as $fn$
declare r overback_private.customer_returns%rowtype;x overback_private.return_inspections%rowtype;o public.customer_orders%rowtype;
 v uuid;item record;cost numeric:=0;why text:=btrim(p_note);lines jsonb;jid uuid;
begin
 if not overback_private.inventory_manager() then raise exception 'return_inspection_denied' using errcode='42501';end if;
 if p_restock is null or why is null or char_length(why) not between 3 and 500 then raise exception 'invalid_return_inspection' using errcode='22023';end if;
 perform overback_private.require_commercial_accounting();
 select * into r from overback_private.customer_returns where id=p_id for update;
 if not found then raise exception 'return_unavailable' using errcode='22023';end if;
 if r.policy_snapshot->>'kind'='partial' then raise exception 'partial_inspection_required' using errcode='22023';end if;
 select * into x from overback_private.return_inspections where return_id=p_id;
 if found then
  if x.restock is distinct from p_restock or x.note is distinct from why then raise exception 'return_inspection_conflict' using errcode='22023';end if;
  return 'received';
 end if;
 if not exists(select 1 from overback_private.return_reviews where return_id=p_id and approved) then raise exception 'return_not_approved' using errcode='22023';end if;
 select * into strict o from public.customer_orders where id=r.order_id for update;
 if o.status<>'delivered' then raise exception 'return_requires_delivery' using errcode='22023';end if;
 if p_restock then
  if exists(select 1 from overback_private.order_stock_issues where order_id=o.id and returned_at is not null) then raise exception 'return_stock_already_reversed' using errcode='22023';end if;
  for v in select distinct variant_id from overback_private.order_stock_issue_lines where order_id=o.id order by 1 loop
   update public.inventory_balances set quantity=quantity where variant_id=v;
   if not found then raise exception 'stock_unavailable' using errcode='22023';end if;
  end loop;
  for item in select s.*,l.expires_on from overback_private.order_stock_issue_lines s join public.inventory_lots l on l.id=s.lot_id where s.order_id=o.id order by s.variant_id,s.lot_id loop
   if item.expires_on is not null and item.expires_on<(clock_timestamp() at time zone 'Asia/Aden')::date then raise exception 'return_expired_stock' using errcode='22023';end if;
   update public.inventory_lots set quantity=quantity+item.quantity where id=item.lot_id and variant_id=item.variant_id;
   if not found then raise exception 'lot_unavailable' using errcode='22023';end if;
   update public.inventory_balances set quantity=quantity+item.quantity,stock_value_yer=stock_value_yer+item.cost_yer,updated_at=clock_timestamp() where variant_id=item.variant_id;
   insert into public.inventory_movements(variant_id,lot_id,kind,quantity_delta,value_delta_yer,reason,actor_id,request_id)
   values(item.variant_id,item.lot_id,'customer_return',item.quantity,item.cost_yer,why,auth.uid(),p_id);
   cost:=cost+item.cost_yer;
  end loop;
  if not exists(select 1 from public.inventory_movements where request_id=p_id and kind='customer_return') then raise exception 'return_stock_issue_missing' using errcode='23514';end if;
 end if;
 lines:=jsonb_build_array(jsonb_build_object('account','4100','debit',r.products_yer,'credit',0));
 if r.delivery_yer>0 then lines:=lines||jsonb_build_array(jsonb_build_object('account','4110','debit',r.delivery_yer,'credit',0));end if;
 lines:=lines||jsonb_build_array(jsonb_build_object('account','2210','debit',0,'credit',r.refund_yer));
 if cost>0 then lines:=lines||jsonb_build_array(jsonb_build_object('account','1200','debit',cost,'credit',0),jsonb_build_object('account','5100','debit',0,'credit',cost));end if;
 jid:=overback_private.post_journal('customer_return',p_id,'استلام مرتجع وإثبات مبلغ الاسترداد',auth.uid(),lines);
 insert into overback_private.return_inspections(return_id,restock,actor_id,note,cost_restored_yer,journal_id) values(p_id,p_restock,auth.uid(),why,cost,jid);
 return 'received';
end $fn$;

create function overback_private.request_partial_return(p_id uuid,p_order uuid,p_reason text,p_lines jsonb)
returns uuid language plpgsql volatile security definer set search_path='' as $fn$
declare o public.customer_orders%rowtype;r overback_private.customer_returns%rowtype;d overback_private.delivery_outcomes%rowtype;
 v record;item jsonb;line record;variant uuid;qty integer;seen uuid[]:='{}';normalized jsonb;policies jsonb:='[]';total numeric:=0;why text:=btrim(p_reason);
begin
 if not overback_private.checkout_customer() then raise exception 'return_access_denied' using errcode='42501';end if;
 if p_id is null or p_order is null or why is null or char_length(why) not between 3 and 500 or jsonb_typeof(p_lines) is distinct from 'array' then raise exception 'invalid_partial_return' using errcode='22023';end if;
 if jsonb_array_length(p_lines) not between 1 and 30 or octet_length(p_lines::text)>10000 then raise exception 'invalid_partial_return' using errcode='22023';end if;
 for item in select value from jsonb_array_elements(p_lines) loop
  if jsonb_typeof(item) is distinct from 'object' or not (item ?& array['variant_id','quantity']) or (select count(*) from jsonb_object_keys(item))<>2 or coalesce(item->>'quantity','') !~ '^[1-9][0-9]?$' then raise exception 'invalid_partial_line' using errcode='22023';end if;
  variant:=(item->>'variant_id')::uuid;
  if variant is null or variant=any(seen) then raise exception 'invalid_partial_line' using errcode='22023';end if;
  seen:=array_append(seen,variant);
 end loop;
 select jsonb_agg(jsonb_build_object('variant_id',(value->>'variant_id')::uuid,'quantity',(value->>'quantity')::integer) order by (value->>'variant_id')::uuid) into normalized from jsonb_array_elements(p_lines);
 perform overback_private.require_commercial_accounting();
 select * into o from public.customer_orders where id=p_order for update;
 if not found or (o.customer_id is distinct from auth.uid() and not overback_private.order_manager()) then raise exception 'return_access_denied' using errcode='42501';end if;
 select * into r from overback_private.customer_returns where order_id=p_order or id=p_id;
 if found then
  if r.id=p_id and r.order_id=p_order and r.requested_by=auth.uid() and r.reason=why and r.policy_snapshot->>'kind'='partial' and r.policy_snapshot->'lines'=normalized then return r.id;end if;
  raise exception 'return_request_conflict' using errcode='22023';
 end if;
 if o.status<>'delivered' then raise exception 'return_requires_delivery' using errcode='22023';end if;
 select * into strict d from overback_private.delivery_outcomes where order_id=o.id and outcome='delivered';
 if not exists(select 1 from overback_private.ledger_journals where source_type='order_delivery' and source_id=o.id and reversal_of is null) then raise exception 'return_accounting_missing' using errcode='22023';end if;
 select * into strict v from overback_private.delivery_accounting_values(o.id);
 for item in select value from jsonb_array_elements(normalized) loop
  variant:=(item->>'variant_id')::uuid;qty:=(item->>'quantity')::integer;
  select l.*,p.id policy_id,p.allowed,p.days into line
  from public.customer_order_lines l join public.catalog_variants cv on cv.id=l.variant_id join public.catalog_products cp on cp.id=cv.product_id
  left join lateral (select rp.* from overback_private.return_policies rp where rp.product_id=cp.id or rp.category_id=cp.category_id order by (rp.product_id is not null) desc limit 1) p on true
  where l.order_id=o.id and l.variant_id=variant;
  if not found or qty>line.quantity then raise exception 'return_quantity_exceeded' using errcode='22023';end if;
  if line.allowed is distinct from true or clock_timestamp()>d.created_at+make_interval(days=>line.days) then raise exception 'return_policy_ineligible' using errcode='22023';end if;
  total:=total+qty*line.unit_display;
  policies:=policies||jsonb_build_array(jsonb_build_object('variant_id',variant,'policy_id',line.policy_id,'days',line.days));
 end loop;
 -- Partial returns never refund delivery; use the original displayed price, not current offers.
 if total<=0 or total>=(o.quote->>'products_display')::numeric or round(total*v.rate_value,6)>v.products_value then raise exception 'partial_must_be_less_than_full' using errcode='22023';end if;
 insert into overback_private.customer_returns(id,order_id,requested_by,reason,currency_code,refund_amount,refund_yer,products_yer,delivery_yer,rate_id,rate,policy_snapshot)
 values(p_id,o.id,auth.uid(),why,o.currency_code,total,round(total*v.rate_value,6),round(total*v.rate_value,6),0,v.rate_key,v.rate_value,jsonb_build_object('kind','partial','lines',normalized,'policies',policies));
 insert into overback_private.partial_return_lines(return_id,variant_id,quantity,unit_display,product_name,variant_name)
 select p_id,l.variant_id,(x.value->>'quantity')::integer,l.unit_display,l.product_name,l.variant_name from jsonb_array_elements(normalized) x join public.customer_order_lines l on l.order_id=o.id and l.variant_id=(x.value->>'variant_id')::uuid;
 return p_id;
end $fn$;

create function overback_private.inspect_partial_return(p_id uuid,p_lots jsonb,p_note text)
returns text language plpgsql volatile security definer set search_path='' as $fn$
declare r overback_private.customer_returns%rowtype;existing_inspection overback_private.return_inspections%rowtype;prior jsonb;
 item jsonb;lot uuid;qty integer;seen uuid[]:='{}';normalized jsonb;row record;variant uuid;cost numeric:=0;part numeric;lines jsonb;jid uuid;why text:=btrim(p_note);
begin
 if not overback_private.inventory_manager() then raise exception 'return_inspection_denied' using errcode='42501';end if;
 if p_id is null or why is null or char_length(why) not between 3 and 500 or jsonb_typeof(p_lots) is distinct from 'array' then raise exception 'invalid_partial_inspection' using errcode='22023';end if;
 if jsonb_array_length(p_lots)>100 or octet_length(p_lots::text)>15000 then raise exception 'invalid_partial_inspection' using errcode='22023';end if;
 for item in select value from jsonb_array_elements(p_lots) loop
  if jsonb_typeof(item) is distinct from 'object' or not(item ?& array['lot_id','quantity']) or (select count(*) from jsonb_object_keys(item))<>2 or coalesce(item->>'quantity','') !~ '^[1-9][0-9]?$' then raise exception 'invalid_partial_inspection' using errcode='22023';end if;
  lot:=(item->>'lot_id')::uuid;if lot is null or lot=any(seen) then raise exception 'invalid_partial_inspection' using errcode='22023';end if;seen:=array_append(seen,lot);
 end loop;
 select coalesce(jsonb_agg(jsonb_build_object('lot_id',(value->>'lot_id')::uuid,'quantity',(value->>'quantity')::integer) order by (value->>'lot_id')::uuid),'[]'::jsonb) into normalized from jsonb_array_elements(p_lots);
 perform overback_private.require_commercial_accounting();
 select * into r from overback_private.customer_returns where id=p_id for update;
 if not found or r.policy_snapshot->>'kind' is distinct from 'partial' then raise exception 'partial_return_unavailable' using errcode='22023';end if;
 select * into existing_inspection from overback_private.return_inspections where return_id=p_id;
 if found then
  select lots into prior from overback_private.partial_return_inspection_payloads where return_id=p_id;
  if prior is distinct from normalized or existing_inspection.note is distinct from why then raise exception 'return_inspection_conflict' using errcode='22023';end if;
  return 'received';
 end if;
 if not exists(select 1 from overback_private.return_reviews where return_id=p_id and approved) then raise exception 'return_not_approved' using errcode='22023';end if;
 if not exists(select 1 from public.customer_orders where id=r.order_id and status='delivered') or not exists(select 1 from overback_private.order_stock_issues where order_id=r.order_id and returned_at is null) then raise exception 'return_stock_issue_missing' using errcode='23514';end if;
 -- Every restock quantity is explicitly identified by original lot. Remaining
 -- selected returned goods are received as non-resellable, with zero restored cost.
 for item in select value from jsonb_array_elements(normalized) loop
  lot:=(item->>'lot_id')::uuid;qty:=(item->>'quantity')::integer;
  select s.*,l.expires_on into row from overback_private.order_stock_issue_lines s join public.inventory_lots l on l.id=s.lot_id join overback_private.partial_return_lines p on p.return_id=p_id and p.variant_id=s.variant_id where s.order_id=r.order_id and s.lot_id=lot;
  if not found or qty>row.quantity then raise exception 'return_quantity_exceeded' using errcode='22023';end if;
  if row.expires_on is not null and row.expires_on<(clock_timestamp() at time zone 'Asia/Aden')::date then raise exception 'return_expired_stock' using errcode='22023';end if;
 end loop;
 if exists(select 1 from overback_private.partial_return_lines p where p.return_id=p_id and p.quantity<(select coalesce(sum((x.value->>'quantity')::integer),0) from jsonb_array_elements(normalized) x join overback_private.order_stock_issue_lines s on s.order_id=r.order_id and s.lot_id=(x.value->>'lot_id')::uuid where s.variant_id=p.variant_id)) then raise exception 'return_quantity_exceeded' using errcode='22023';end if;
 for variant in select distinct s.variant_id from jsonb_array_elements(normalized) x join overback_private.order_stock_issue_lines s on s.order_id=r.order_id and s.lot_id=(x.value->>'lot_id')::uuid order by 1 loop
  update public.inventory_balances set quantity=quantity where variant_id=variant;if not found then raise exception 'stock_unavailable' using errcode='22023';end if;
 end loop;
 for row in select s.*, (x.value->>'quantity')::integer restore_qty from jsonb_array_elements(normalized) x join overback_private.order_stock_issue_lines s on s.order_id=r.order_id and s.lot_id=(x.value->>'lot_id')::uuid order by s.variant_id,s.lot_id loop
  part:=round(row.cost_yer*row.restore_qty/row.quantity,6);
  update public.inventory_lots set quantity=quantity+row.restore_qty where id=row.lot_id and variant_id=row.variant_id;
  if not found then raise exception 'lot_unavailable' using errcode='22023';end if;
  update public.inventory_balances set quantity=quantity+row.restore_qty,stock_value_yer=stock_value_yer+part,updated_at=clock_timestamp() where variant_id=row.variant_id;
  insert into public.inventory_movements(variant_id,lot_id,kind,quantity_delta,value_delta_yer,reason,actor_id,request_id)
  values(row.variant_id,row.lot_id,'customer_return',row.restore_qty,part,why,auth.uid(),p_id);
  cost:=cost+part;
 end loop;
 lines:=jsonb_build_array(jsonb_build_object('account','4100','debit',r.products_yer,'credit',0),jsonb_build_object('account','2210','debit',0,'credit',r.refund_yer));
 if cost>0 then lines:=lines||jsonb_build_array(jsonb_build_object('account','1200','debit',cost,'credit',0),jsonb_build_object('account','5100','debit',0,'credit',cost));end if;
 jid:=overback_private.post_journal('customer_return',p_id,'استلام مرتجع جزئي وإثبات الاسترداد',auth.uid(),lines);
 insert into overback_private.return_inspections(return_id,restock,actor_id,note,cost_restored_yer,journal_id) values(p_id,jsonb_array_length(normalized)>0,auth.uid(),why,cost,jid);
 insert into overback_private.partial_return_inspection_payloads(return_id,lots) values(p_id,normalized);
 return 'received';
end $fn$;

create function overback_private.partial_return_details(p_ids uuid[])
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
begin
 if not (overback_private.order_manager() or overback_private.inventory_manager() or overback_private.payment_manager()) then raise exception 'return_access_denied' using errcode='42501';end if;
 if p_ids is null or cardinality(p_ids)>20 or array_position(p_ids,null) is not null then raise exception 'invalid_return_page' using errcode='22023';end if;
 return coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'lines',(select jsonb_agg(jsonb_build_object('variant_id',p.variant_id,'quantity',p.quantity,'product_name',p.product_name,'variant_name',p.variant_name) order by p.variant_id) from overback_private.partial_return_lines p where p.return_id=r.id),'lots',case when overback_private.inventory_manager() then coalesce((select jsonb_agg(jsonb_build_object('lot_id',s.lot_id,'variant_id',s.variant_id,'lot_code',l.lot_code,'quantity',least(s.quantity,p.quantity),'expired',l.expires_on is not null and l.expires_on<(statement_timestamp() at time zone 'Asia/Aden')::date) order by s.variant_id,s.lot_id) from overback_private.order_stock_issue_lines s join public.inventory_lots l on l.id=s.lot_id join overback_private.partial_return_lines p on p.return_id=r.id and p.variant_id=s.variant_id where s.order_id=r.order_id),'[]'::jsonb) else '[]'::jsonb end) order by r.id)
 from overback_private.customer_returns r where r.id=any(p_ids) and r.policy_snapshot->>'kind'='partial'),'[]'::jsonb);
end $fn$;
revoke all on function overback_private.request_partial_return(uuid,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function overback_private.request_partial_return(uuid,uuid,text,jsonb) to authenticated;
create function public.overback_request_partial_return(p_id uuid,p_order uuid,p_reason text,p_lines jsonb) returns uuid language sql volatile security invoker set search_path='' as $fn$ select overback_private.request_partial_return(p_id,p_order,p_reason,p_lines) $fn$;
revoke all on function public.overback_request_partial_return(uuid,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.overback_request_partial_return(uuid,uuid,text,jsonb) to authenticated;
revoke all on function overback_private.inspect_partial_return(uuid,jsonb,text) from public,anon,authenticated;
grant execute on function overback_private.inspect_partial_return(uuid,jsonb,text) to authenticated;
create function public.overback_inspect_partial_return(p_id uuid,p_lots jsonb,p_note text) returns text language sql volatile security invoker set search_path='' as $fn$ select overback_private.inspect_partial_return(p_id,p_lots,p_note) $fn$;
revoke all on function public.overback_inspect_partial_return(uuid,jsonb,text) from public,anon,authenticated;
grant execute on function public.overback_inspect_partial_return(uuid,jsonb,text) to authenticated;
revoke all on function overback_private.partial_return_details(uuid[]) from public,anon,authenticated;
grant execute on function overback_private.partial_return_details(uuid[]) to authenticated;
create function public.overback_partial_return_details(p_ids uuid[]) returns jsonb language sql stable security invoker set search_path='' as $fn$ select overback_private.partial_return_details(p_ids) $fn$;
revoke all on function public.overback_partial_return_details(uuid[]) from public,anon,authenticated;
grant execute on function public.overback_partial_return_details(uuid[]) to authenticated;
