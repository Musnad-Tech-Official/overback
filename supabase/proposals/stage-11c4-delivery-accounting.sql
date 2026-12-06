-- 11C4 candidate: actual delivery recognizes revenue and cost, never dispatch or failure.
-- Preserve original collection amount and exact six-decimal base equivalent.
alter table overback_private.courier_collections alter column amount_yer type numeric(26,6);
create trigger delivery_outcome_immutable before update or delete on overback_private.delivery_outcomes for each row execute function overback_private.ledger_immutable();
create trigger courier_collection_immutable before update or delete on overback_private.courier_collections for each row execute function overback_private.ledger_immutable();

-- Authoritative frozen checkout rate; total from the actual display currency charge.
-- Allocate delivery's rounded equivalent first, and the remaining exact total to product revenue.
create function overback_private.delivery_accounting_values(p_order uuid)
returns table(total_value numeric,products_value numeric,delivery_value numeric,original_value numeric,rate_value numeric,rate_key uuid)
language plpgsql stable security invoker set search_path='' as $fn$
declare o public.customer_orders%rowtype; pd numeric; dd numeric; line_total numeric;
begin
 select * into strict o from public.customer_orders where id=p_order;
 rate_value:=(o.quote->>'yer_per_unit')::numeric;rate_key:=(o.quote->>'rate_id')::uuid;
 original_value:=o.total_display;
 pd:=(o.quote->>'products_display')::numeric;dd:=(o.quote->>'delivery_display')::numeric;
 select sum(quantity*unit_display) into line_total from public.customer_order_lines where order_id=p_order;
 if rate_value is null or rate_value<=0 or pd is null or dd is null or pd<0 or dd<0 or original_value<=0
 or line_total is distinct from pd or original_value is distinct from pd+dd or original_value is distinct from (o.quote->>'total_display')::numeric
 or o.quote->>'currency' is distinct from o.currency_code
 or (o.currency_code='YER' and (rate_value<>1 or rate_key is not null))
 or (o.currency_code<>'YER' and not exists(select 1 from overback_private.exchange_rate_history h where h.id=rate_key and h.region_id=o.region_id and h.currency_code=o.currency_code and h.yer_per_unit=rate_value))
 then raise exception 'delivery_accounting_quote_mismatch' using errcode='23514';end if;
 total_value:=round(original_value*rate_value,6);
 delivery_value:=round(dd*rate_value,6);
 products_value:=total_value-delivery_value;
 if total_value<=0 or products_value<0 or delivery_value<0 then raise exception 'delivery_accounting_zero_or_negative' using errcode='22023';end if;
 return next;
end $fn$;
revoke all on function overback_private.delivery_accounting_values(uuid) from public,anon,authenticated;

create or replace function overback_private.record_delivery(p_order uuid,p_outcome text,p_amount text,p_note text)
returns text language plpgsql volatile security definer set search_path='' as $fn$
declare o public.customer_orders%rowtype;i overback_private.order_stock_issues%rowtype;
 prior overback_private.delivery_outcomes%rowtype; why text:=btrim(p_note); amount numeric;
begin
 if not overback_private.courier_access() then raise exception 'courier_access_denied' using errcode='42501';end if;
 if p_outcome is null or p_outcome not in ('delivered','delivery_failed') or why is null or char_length(why) not between 3 and 500 or p_amount is null or p_amount !~ '^[0-9]{1,24}(\.[0-9]{1,2})?$' then raise exception 'invalid_delivery' using errcode='22023';end if;
 amount:=p_amount::numeric;
 perform pg_advisory_xact_lock(994116);
 select * into o from public.customer_orders where id=p_order for update;
 if not found then raise exception 'order_unavailable' using errcode='42501';end if;
 select * into i from overback_private.order_stock_issues where order_id=o.id and courier_id=auth.uid();
 if not found then raise exception 'order_unavailable' using errcode='42501';end if;
 if amount<>(case when p_outcome='delivered' and o.payment_method='cash_on_delivery' then o.total_display else 0 end) then raise exception 'collection_mismatch' using errcode='22023';end if;
 select * into prior from overback_private.delivery_outcomes where order_id=o.id;
 if found then
  if prior.outcome=p_outcome and prior.note=why and prior.courier_id=auth.uid() then return prior.outcome;end if;
  raise exception 'delivery_conflict' using errcode='22023';
 end if;
 if o.status<>'out_for_delivery' or i.returned_at is not null then raise exception 'invalid_order_state' using errcode='22023';end if;
 if o.payment_method='manual_transfer' and not exists(select 1 from public.order_transfers t where t.order_id=o.id and t.status='verified') then raise exception 'payment_not_verified' using errcode='22023';end if;
 insert into overback_private.delivery_outcomes(order_id,courier_id,outcome,note) values(o.id,auth.uid(),p_outcome,why);
 if p_outcome='delivered' and o.payment_method='cash_on_delivery' then
  insert into overback_private.courier_collections(order_id,courier_id,currency_code,amount,amount_yer) values(o.id,auth.uid(),o.currency_code,amount,case when exists(select 1 from overback_private.accounting_cutover) then (select v.total_value from overback_private.delivery_accounting_values(o.id) v) else o.total_yer end);
 end if;
 update public.customer_orders set status=p_outcome,updated_at=clock_timestamp() where id=o.id;
 insert into overback_private.order_events(order_id,actor_id,previous_status,new_status,reason) values(o.id,auth.uid(),o.status,p_outcome,'courier_outcome');
 return p_outcome;
end $fn$;

-- Derive the whole journal from immutable delivery, shipment, payment and order snapshots.
create function overback_private.delivery_journal_lines(p_order uuid)
returns jsonb language plpgsql stable security invoker set search_path='' as $fn$
declare o public.customer_orders%rowtype; d overback_private.delivery_outcomes%rowtype; i overback_private.order_stock_issues%rowtype;
 v record; cost numeric; account text; lines jsonb; prior uuid;
begin
 select * into strict o from public.customer_orders where id=p_order;
 select * into strict d from overback_private.delivery_outcomes where order_id=p_order;
 select * into strict i from overback_private.order_stock_issues where order_id=p_order;
 if o.status<>'delivered' or d.outcome<>'delivered' or d.courier_id<>i.courier_id or i.returned_at is not null then raise exception 'delivery_accounting_source_mismatch' using errcode='23514';end if;
 select * into strict v from overback_private.delivery_accounting_values(p_order);
 cost:=overback_private.shipment_accounting_cost(p_order,false);
 if cost>0 and not exists(select 1 from overback_private.ledger_journals j where j.source_type='stock_dispatch' and j.source_id=p_order and j.total_yer=cost and j.reversal_of is null and not exists(select 1 from overback_private.ledger_journals r where r.reversal_of=j.id)) then raise exception 'delivery_dispatch_journal_required' using errcode='23514';end if;
 if o.payment_method='manual_transfer' then
  if exists(select 1 from overback_private.courier_collections where order_id=p_order) or not exists(
   select 1 from public.order_transfers t join overback_private.ledger_journals j on j.source_type='verified_transfer' and j.source_id=t.order_id
   join overback_private.ledger_lines l on l.journal_id=j.id and l.account_code='2200'
   where t.order_id=p_order and t.status='verified' and t.currency_code=o.currency_code and t.verified_amount=v.original_value
   and l.credit_yer=v.total_value and j.total_yer=v.total_value and j.reversal_of is null
   and not exists(select 1 from overback_private.ledger_journals r where r.reversal_of=j.id)
  ) then raise exception 'delivery_advance_journal_required' using errcode='23514';end if;
  account:='2200';
 elsif o.payment_method='cash_on_delivery' then
  if not exists(select 1 from overback_private.courier_collections c where c.order_id=p_order and c.courier_id=d.courier_id and c.currency_code=o.currency_code and c.amount=v.original_value and c.amount_yer=v.total_value) then raise exception 'delivery_collection_mismatch' using errcode='23514';end if;
  account:='1120';
 else raise exception 'delivery_payment_unsupported' using errcode='22023';
 end if;
 lines:=jsonb_build_array(jsonb_build_object('account',account,'debit',v.total_value,'credit',0));
 if v.products_value>0 then lines:=lines||jsonb_build_array(jsonb_build_object('account','4100','debit',0,'credit',v.products_value));end if;
 if v.delivery_value>0 then lines:=lines||jsonb_build_array(jsonb_build_object('account','4110','debit',0,'credit',v.delivery_value));end if;
 if cost>0 then lines:=lines||jsonb_build_array(jsonb_build_object('account','5100','debit',cost,'credit',0),jsonb_build_object('account','1210','debit',0,'credit',cost));end if;
 return lines;
end $fn$;
revoke all on function overback_private.delivery_journal_lines(uuid) from public,anon,authenticated;
create function overback_private.post_delivery_accounting()
returns trigger language plpgsql security definer set search_path='' as $fn$
begin
 if new.status=old.status or new.status<>'delivered' or not exists(select 1 from overback_private.accounting_cutover) then return new;end if;
 if old.status<>'out_for_delivery' or not overback_private.courier_access() or not exists(select 1 from overback_private.delivery_outcomes where order_id=new.id and courier_id=auth.uid() and outcome='delivered') then raise exception 'delivery_accounting_source_mismatch' using errcode='23514';end if;
 perform overback_private.post_journal('order_delivery',new.id,'إيراد الطلب وتكلفة البضاعة عند التسليم',auth.uid(),overback_private.delivery_journal_lines(new.id));
 return new;
end $fn$;
revoke all on function overback_private.post_delivery_accounting() from public,anon,authenticated;
create trigger delivery_accounting_on_status after update of status on public.customer_orders for each row execute function overback_private.post_delivery_accounting();

create function overback_private.assert_delivery_accounting()
returns trigger language plpgsql security definer set search_path='' as $fn$
declare actual jsonb;
begin
 if new.source_type<>'order_delivery' then return null;end if;
 select jsonb_agg(jsonb_build_object('account',account_code,'debit',debit_yer,'credit',credit_yer) order by line_no) into actual from overback_private.ledger_lines where journal_id=new.id;
 if new.reversal_of is not null or actual is distinct from overback_private.delivery_journal_lines(new.source_id)
 or not exists(select 1 from overback_private.delivery_outcomes where order_id=new.source_id and courier_id=new.actor_id and outcome='delivered') then raise exception 'delivery_journal_mismatch' using errcode='23514';end if;
 return null;
end $fn$;
revoke all on function overback_private.assert_delivery_accounting() from public,anon,authenticated;
create constraint trigger delivery_journal_complete after insert on overback_private.ledger_journals deferrable initially deferred for each row execute function overback_private.assert_delivery_accounting();
