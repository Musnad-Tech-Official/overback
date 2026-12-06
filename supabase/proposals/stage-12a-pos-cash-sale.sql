-- Stage 12A candidate: immediate cash counter sale, same stock and ledger as online orders.
-- No fabricated customer/Auth identity, no delivery event, no arbitrary price or credit sale.
alter table public.inventory_movements drop constraint inventory_movements_kind_check;
alter table public.inventory_movements add constraint inventory_movements_kind_check check(kind in ('receipt','stocktake','damage','order_issue','order_return','pos_sale'));
create table overback_private.pos_sales(
 id uuid primary key,actor_id uuid not null,region_id uuid not null references public.pricing_regions(id),
 currency_code text not null references public.currencies(code),cash_account_id uuid not null references overback_private.finance_subaccounts(id),
 request_lines jsonb not null,quote jsonb not null,amount numeric(26,2) not null check(amount>0),
 revenue_yer numeric(26,6) not null check(revenue_yer>0),cost_yer numeric(26,6) not null check(cost_yer>=0),
 journal_id uuid not null unique references overback_private.ledger_journals(id),created_at timestamptz not null default clock_timestamp()
);
create table overback_private.pos_sale_lots(
 sale_id uuid not null references overback_private.pos_sales(id),lot_id uuid not null references public.inventory_lots(id),
 variant_id uuid not null references public.catalog_variants(id),quantity integer not null check(quantity between 1 and 99),
 cost_yer numeric(26,6) not null check(cost_yer>=0),primary key(sale_id,lot_id)
);
alter table overback_private.pos_sales enable row level security;
alter table overback_private.pos_sale_lots enable row level security;
revoke all on overback_private.pos_sales,overback_private.pos_sale_lots from public,anon,authenticated;
create trigger pos_sales_immutable before update or delete on overback_private.pos_sales for each row execute function overback_private.ledger_immutable();
create trigger pos_sale_lots_immutable before update or delete on overback_private.pos_sale_lots for each row execute function overback_private.ledger_immutable();

create function overback_private.pos_quote(p_region uuid,p_currency text,p_lines jsonb)
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
declare item jsonb;v uuid;qty integer;offer record; rate numeric:=1;rate_key uuid; total numeric:=0;seen uuid[]:='{}'; snapshots jsonb:='[]';available bigint;
begin
 if not overback_private.order_manager() then raise exception 'pos_access_denied' using errcode='42501';end if;
 if p_region is null or p_currency is null or p_currency not in ('YER','SAR','USD') or jsonb_typeof(p_lines) is distinct from 'array' then raise exception 'invalid_pos_quote' using errcode='22023';end if;
 if jsonb_array_length(p_lines) not between 1 and 30 or octet_length(p_lines::text)>10000 then raise exception 'invalid_pos_quote' using errcode='22023';end if;
 if not exists(select 1 from public.pricing_regions where id=p_region and active) or not exists(select 1 from public.currencies where code=p_currency and enabled) then raise exception 'pos_region_currency_unavailable' using errcode='22023';end if;
 if p_currency<>'YER' then
  select yer_per_unit,rate_id into rate,rate_key from public.current_exchange_rates where region_id=p_region and currency_code=p_currency;
  if not found or rate<=0 then raise exception 'currency_unavailable' using errcode='22023';end if;
 end if;
 for item in select value from jsonb_array_elements(p_lines) order by value->>'variant_id' loop
  if jsonb_typeof(item) is distinct from 'object' or coalesce(item->>'quantity','') !~ '^[1-9][0-9]?$' then raise exception 'invalid_pos_line' using errcode='22023';end if;
  v:=(item->>'variant_id')::uuid;qty:=(item->>'quantity')::integer;
  if v is null or v=any(seen) then raise exception 'duplicate_or_missing_variant' using errcode='22023';end if;
  seen:=array_append(seen,v);
  select o.* into offer from public.catalog_offers o where o.variant_id=v and o.region_id=p_region and o.currency_code=p_currency;
  if not found then raise exception 'offer_unavailable' using errcode='22023';end if;
  select coalesce(sum(greatest(l.quantity-overback_private.held_quantity(l.id),0)),0) into available from public.inventory_lots l where l.variant_id=v and (l.expires_on is null or l.expires_on >=(statement_timestamp() at time zone 'Asia/Aden')::date);
  if available<qty then raise exception 'insufficient_stock' using errcode='22023';end if;
  total:=total+offer.display_price::numeric*qty;
  snapshots:=snapshots||jsonb_build_array(jsonb_build_object('variant_id',v,'quantity',qty,'product_name',offer.product_name,'variant_name',offer.variant_name,'unit_yer',offer.price_yer,'unit_display',offer.display_price));
 end loop;
 if total<=0 or total<>round(total,2) then raise exception 'invalid_pos_total' using errcode='22023';end if;
 return jsonb_build_object('region_id',p_region,'currency',p_currency,'rate_id',rate_key,'yer_per_unit',rate::text,'lines',snapshots,'total_display',total::text,'total_yer',round(total*rate,6)::text);
end $fn$;
revoke all on function overback_private.pos_quote(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function overback_private.pos_quote(uuid,text,jsonb) to authenticated;
create function public.overback_pos_quote(p_region uuid,p_currency text,p_lines jsonb)
returns jsonb language sql stable security invoker set search_path='' as $fn$ select overback_private.pos_quote(p_region,p_currency,p_lines) $fn$;
revoke all on function public.overback_pos_quote(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.overback_pos_quote(uuid,text,jsonb) to authenticated;

create function overback_private.post_pos_sale(p_id uuid,p_region uuid,p_currency text,p_lines jsonb,p_quote jsonb,p_account uuid,p_amount text)
returns uuid language plpgsql volatile security definer set search_path='' as $fn$
declare prior overback_private.pos_sales%rowtype;q jsonb;item jsonb;v uuid;qty int;remaining int;take_qty int;batch record;
 bal public.inventory_balances%rowtype;cum bigint;previous_cost numeric;cum_cost numeric;part_cost numeric;cost numeric:=0;
 amount numeric;revenue numeric;rate numeric;rate_key uuid; journal uuid;lines jsonb;lots jsonb:='[]';
begin
 if not overback_private.order_manager() then raise exception 'pos_access_denied' using errcode='42501';end if;
 if p_id is null or p_account is null or p_amount is null or p_amount !~ '^[0-9]{1,24}(\.[0-9]{1,2})?$' or jsonb_typeof(p_quote) is distinct from 'object' or octet_length(p_quote::text)>30000 then raise exception 'invalid_pos_sale' using errcode='22023';end if;
 amount:=p_amount::numeric;
 perform overback_private.require_commercial_accounting();
 select * into prior from overback_private.pos_sales where id=p_id;
 if found then
  if prior.actor_id<>auth.uid() or prior.region_id is distinct from p_region or prior.currency_code is distinct from p_currency or prior.request_lines is distinct from p_lines or prior.quote is distinct from p_quote or prior.cash_account_id<>p_account or prior.amount<>amount then raise exception 'pos_sale_conflict' using errcode='22023';end if;
  return prior.id;
 end if;
 if not exists(select 1 from overback_private.finance_subaccounts s where s.id=p_account and s.kind='cash' and s.currency_code=p_currency and overback_private.finance_account_state(s.id)='active') then raise exception 'pos_cash_account_unavailable' using errcode='22023';end if;
 q:=overback_private.pos_quote(p_region,p_currency,p_lines);
 if q is distinct from p_quote or amount<>(q->>'total_display')::numeric then raise exception 'pos_quote_or_amount_changed' using errcode='22023';end if;
 for v in select (value->>'variant_id')::uuid from jsonb_array_elements(q->'lines') order by 1 loop
  update public.inventory_balances set quantity=quantity where variant_id=v;
  if not found then raise exception 'insufficient_stock' using errcode='22023';end if;
 end loop;
 for item in select value from jsonb_array_elements(q->'lines') loop
  v:=(item->>'variant_id')::uuid;qty:=(item->>'quantity')::int;remaining:=qty;
  select * into strict bal from public.inventory_balances where variant_id=v for update;
  if bal.quantity<qty or bal.quantity<>(select coalesce(sum(quantity),0) from public.inventory_lots where variant_id=v) then raise exception 'invalid_stock_balance' using errcode='22023';end if;
  cum:=0;previous_cost:=0;
  for batch in select l.id,l.quantity from public.inventory_lots l where l.variant_id=v and l.quantity>0 and (l.expires_on is null or l.expires_on>=(clock_timestamp() at time zone 'Asia/Aden')::date) order by l.expires_on nulls last,l.received_at,l.id for update of l loop
   exit when remaining=0;
   take_qty:=least(remaining,greatest(batch.quantity-overback_private.held_quantity(batch.id),0));
   if take_qty=0 then continue;end if;
   cum:=cum+take_qty;cum_cost:=case when cum=bal.quantity then bal.stock_value_yer else round(cum*bal.stock_value_yer/bal.quantity,6) end;
   part_cost:=cum_cost-previous_cost;
   update public.inventory_lots set quantity=quantity-take_qty where id=batch.id;
   insert into public.inventory_movements(variant_id,lot_id,kind,quantity_delta,value_delta_yer,reason,actor_id,request_id) values(v,batch.id,'pos_sale',-take_qty,-part_cost,'بيع نقدي مباشر',auth.uid(),p_id);
   lots:=lots||jsonb_build_array(jsonb_build_object('lot_id',batch.id,'variant_id',v,'quantity',take_qty,'cost_yer',part_cost));
   previous_cost:=cum_cost;remaining:=remaining-take_qty;
  end loop;
  if remaining<>0 then raise exception 'insufficient_stock' using errcode='22023';end if;
  update public.inventory_balances set quantity=quantity-qty,stock_value_yer=stock_value_yer-previous_cost,updated_at=clock_timestamp() where variant_id=v;
  cost:=cost+previous_cost;
 end loop;
 revenue:=(q->>'total_yer')::numeric;rate:=(q->>'yer_per_unit')::numeric;rate_key:=(q->>'rate_id')::uuid;
 lines:=jsonb_build_array(jsonb_build_object('account','1100','debit',revenue,'credit',0),jsonb_build_object('account','4100','debit',0,'credit',revenue));
 if cost>0 then lines:=lines||jsonb_build_array(jsonb_build_object('account','5100','debit',cost,'credit',0),jsonb_build_object('account','1200','debit',0,'credit',cost));end if;
 journal:=overback_private.post_journal('pos_sale',p_id,'بيع نقدي مباشر',auth.uid(),lines);
 insert into overback_private.finance_subledger_lines(journal_id,line_no,subaccount_id,currency_code,original_amount,rate_id,yer_per_unit,amount_yer) values(journal,1,p_account,p_currency,amount,rate_key,rate,revenue);
 insert into overback_private.pos_sales(id,actor_id,region_id,currency_code,cash_account_id,request_lines,quote,amount,revenue_yer,cost_yer,journal_id) values(p_id,auth.uid(),p_region,p_currency,p_account,p_lines,q,amount,revenue,cost,journal);
 insert into overback_private.pos_sale_lots(sale_id,lot_id,variant_id,quantity,cost_yer) select p_id,(value->>'lot_id')::uuid,(value->>'variant_id')::uuid,(value->>'quantity')::int,(value->>'cost_yer')::numeric from jsonb_array_elements(lots);
 return p_id;
end $fn$;
revoke all on function overback_private.post_pos_sale(uuid,uuid,text,jsonb,jsonb,uuid,text) from public,anon,authenticated;
grant execute on function overback_private.post_pos_sale(uuid,uuid,text,jsonb,jsonb,uuid,text) to authenticated;
create function public.overback_post_pos_sale(p_id uuid,p_region uuid,p_currency text,p_lines jsonb,p_quote jsonb,p_account uuid,p_amount text)
returns uuid language sql volatile security invoker set search_path='' as $fn$ select overback_private.post_pos_sale(p_id,p_region,p_currency,p_lines,p_quote,p_account,p_amount) $fn$;
revoke all on function public.overback_post_pos_sale(uuid,uuid,text,jsonb,jsonb,uuid,text) from public,anon,authenticated;
grant execute on function public.overback_post_pos_sale(uuid,uuid,text,jsonb,jsonb,uuid,text) to authenticated;

-- Cashier only sees eligible account labels, not balances or financial identity details.
create function overback_private.pos_cash_options()
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
begin
 if not overback_private.order_manager() then raise exception 'pos_access_denied' using errcode='42501';end if;
 return jsonb_build_object('enabled',exists(select 1 from overback_private.accounting_cutover),'accounts',coalesce((select jsonb_agg(to_jsonb(q) order by q.currency_code,q.label,q.id) from (select a.id,a.label,a.currency_code from overback_private.finance_subaccounts a where a.kind='cash' and overback_private.finance_account_state(a.id)='active' order by a.currency_code,a.label,a.id limit 151)q),'[]'::jsonb));
end $fn$;
revoke all on function overback_private.pos_cash_options() from public,anon,authenticated;
grant execute on function overback_private.pos_cash_options() to authenticated;
create function public.overback_pos_cash_options()
returns jsonb language sql stable security invoker set search_path='' as $fn$ select overback_private.pos_cash_options() $fn$;
revoke all on function public.overback_pos_cash_options() from public,anon,authenticated;
grant execute on function public.overback_pos_cash_options() to authenticated;
