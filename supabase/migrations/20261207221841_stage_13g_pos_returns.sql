-- Full cash POS return. Original sale/receipt is never edited.
-- Receipt and payout are separate, independently idempotent ledger events.
create table overback_private.pos_returns(
 id uuid primary key default gen_random_uuid(),sale_id uuid not null unique references overback_private.pos_sales(id),
 actor_id uuid not null,note text not null check(char_length(note) between 3 and 500),
 restock boolean not null,cost_restored_yer numeric(26,6) not null check(cost_restored_yer>=0),
 journal_id uuid not null unique references overback_private.ledger_journals(id),
 created_at timestamptz not null default clock_timestamp(),check(restock or cost_restored_yer=0)
);
create table overback_private.pos_return_payouts(
 return_id uuid primary key references overback_private.pos_returns(id),
 actor_id uuid not null,note text not null check(char_length(note) between 3 and 500),
 journal_id uuid not null unique references overback_private.ledger_journals(id),
 created_at timestamptz not null default clock_timestamp()
);
alter table overback_private.pos_returns enable row level security;
alter table overback_private.pos_return_payouts enable row level security;
revoke all on overback_private.pos_returns,overback_private.pos_return_payouts from public,anon,authenticated;
create trigger pos_return_immutable before update or delete on overback_private.pos_returns for each row execute function overback_private.ledger_immutable();
create trigger pos_return_payout_immutable before update or delete on overback_private.pos_return_payouts for each row execute function overback_private.ledger_immutable();
create function overback_private.pos_return_manager()
returns boolean language sql stable security invoker set search_path='' as $fn$
 select overback_private.checkout_customer() and exists(select 1 from public.staff_memberships m where m.user_id=auth.uid() and m.active and m.role in ('owner','admin'))
$fn$;
revoke all on function overback_private.pos_return_manager() from public,anon,authenticated;

create function overback_private.receive_pos_return(p_sale uuid,p_restock boolean,p_note text)
returns uuid language plpgsql volatile security definer set search_path='' as $fn$
declare s overback_private.pos_sales%rowtype;r overback_private.pos_returns%rowtype;
 k uuid:=gen_random_uuid();why text:=btrim(p_note);v uuid;item record;cost numeric:=0;lines jsonb;jid uuid;
begin
 if not overback_private.pos_return_manager() then raise exception 'pos_return_denied' using errcode='42501';end if;
 if p_sale is null or p_restock is null or why is null or char_length(why) not between 3 and 500 then raise exception 'invalid_pos_return' using errcode='22023';end if;
 perform overback_private.require_commercial_accounting();
 select * into s from overback_private.pos_sales where id=p_sale for update;
 if not found then raise exception 'return_unavailable' using errcode='22023';end if;
 select * into r from overback_private.pos_returns where sale_id=s.id;
 if found then
  if r.restock is distinct from p_restock or r.note is distinct from why then raise exception 'return_inspection_conflict' using errcode='22023';end if;
  return r.id;
 end if;
 if not exists(select 1 from overback_private.ledger_journals j where j.id=s.journal_id and j.source_type='pos_sale' and j.source_id=s.id and j.reversal_of is null and not exists(select 1 from overback_private.ledger_journals z where z.reversal_of=j.id)) then raise exception 'return_accounting_missing' using errcode='23514';end if;
 if jsonb_array_length(s.quote->'lines')=0 or exists(
 select 1 from jsonb_array_elements(s.quote->'lines') x
 left join public.catalog_variants cv on cv.id=(x.value->>'variant_id')::uuid
 left join public.catalog_products cp on cp.id=cv.product_id
 left join lateral(select rp.* from overback_private.return_policies rp where rp.product_id=cp.id or rp.category_id=cp.category_id order by (rp.product_id is not null) desc limit 1) p on true
 where p.allowed is distinct from true or clock_timestamp()>s.created_at+make_interval(days=>p.days)
 ) then raise exception 'return_policy_ineligible' using errcode='22023';end if;
 if not exists(select 1 from overback_private.pos_sale_lots where sale_id=s.id)
 or exists(select 1 from (select variant_id,sum(quantity) qty from overback_private.pos_sale_lots where sale_id=s.id group by variant_id) a full join (select (x.value->>'variant_id')::uuid variant_id,(x.value->>'quantity')::bigint qty from jsonb_array_elements(s.quote->'lines') x) b using(variant_id) where a.qty is distinct from b.qty)
 or (select sum(cost_yer) from overback_private.pos_sale_lots where sale_id=s.id) is distinct from s.cost_yer then raise exception 'return_stock_issue_missing' using errcode='23514';end if;
 if p_restock then
  for v in select distinct variant_id from overback_private.pos_sale_lots where sale_id=s.id order by 1 loop
   update public.inventory_balances set quantity=quantity where variant_id=v;if not found then raise exception 'stock_unavailable' using errcode='22023';end if;
  end loop;
  for item in select p.*,l.expires_on from overback_private.pos_sale_lots p join public.inventory_lots l on l.id=p.lot_id where p.sale_id=s.id order by p.variant_id,p.lot_id loop
   if item.expires_on is not null and item.expires_on<(clock_timestamp() at time zone 'Asia/Aden')::date then raise exception 'return_expired_stock' using errcode='22023';end if;
   update public.inventory_lots set quantity=quantity+item.quantity where id=item.lot_id and variant_id=item.variant_id;
   if not found then raise exception 'lot_unavailable' using errcode='22023';end if;
   update public.inventory_balances set quantity=quantity+item.quantity,stock_value_yer=stock_value_yer+item.cost_yer,updated_at=clock_timestamp() where variant_id=item.variant_id;
   insert into public.inventory_movements(variant_id,lot_id,kind,quantity_delta,value_delta_yer,reason,actor_id,request_id)
   values(item.variant_id,item.lot_id,'customer_return',item.quantity,item.cost_yer,why,auth.uid(),k);
   cost:=cost+item.cost_yer;
  end loop;
 end if;
 lines:=jsonb_build_array(jsonb_build_object('account','4100','debit',s.revenue_yer,'credit',0),jsonb_build_object('account','2210','debit',0,'credit',s.revenue_yer));
 if cost>0 then lines:=lines||jsonb_build_array(jsonb_build_object('account','1200','debit',cost,'credit',0),jsonb_build_object('account','5100','debit',0,'credit',cost));end if;
 jid:=overback_private.post_journal('pos_return',k,'استلام مرتجع بيع نقدي',auth.uid(),lines);
 insert into overback_private.pos_returns(id,sale_id,actor_id,note,restock,cost_restored_yer,journal_id) values(k,s.id,auth.uid(),why,p_restock,cost,jid);
 return k;
end $fn$;
create function overback_private.pay_pos_return(p_sale uuid,p_note text)
returns text language plpgsql volatile security definer set search_path='' as $fn$
declare s overback_private.pos_sales%rowtype;r overback_private.pos_returns%rowtype;p overback_private.pos_return_payouts%rowtype;
 a overback_private.finance_subaccounts%rowtype;original overback_private.finance_subledger_lines%rowtype;bal record;why text:=btrim(p_note);jid uuid;
begin
 if not overback_private.pos_return_manager() then raise exception 'pos_return_denied' using errcode='42501';end if;
 if p_sale is null or why is null or char_length(why) not between 3 and 500 then raise exception 'invalid_pos_return' using errcode='22023';end if;
 perform overback_private.require_commercial_accounting();
 select * into s from overback_private.pos_sales where id=p_sale for update;
 if not found then raise exception 'return_unavailable' using errcode='22023';end if;
 select * into r from overback_private.pos_returns where sale_id=s.id;
 if not found then raise exception 'return_not_received' using errcode='22023';end if;
 select * into p from overback_private.pos_return_payouts where return_id=r.id;
 if found then
  if p.note is distinct from why then raise exception 'return_refund_conflict' using errcode='22023';end if;
  return 'refunded';
 end if;
 select * into original from overback_private.finance_subledger_lines where journal_id=s.journal_id and line_no=1;
 if not found or original.subaccount_id is distinct from s.cash_account_id or original.currency_code is distinct from s.currency_code or original.original_amount is distinct from s.amount or original.amount_yer is distinct from s.revenue_yer then raise exception 'return_accounting_missing' using errcode='23514';end if;
 select * into a from overback_private.finance_subaccounts where id=s.cash_account_id;
 if not found or a.kind<>'cash' or a.currency_code<>s.currency_code or overback_private.finance_account_state(a.id)<>'active' then raise exception 'return_account_unavailable' using errcode='22023';end if;
 select * into strict bal from overback_private.finance_account_balance(a.id);
 if bal.original_balance<s.amount or bal.balance_yer<s.revenue_yer then raise exception 'return_insufficient_account_balance' using errcode='22023';end if;
 jid:=overback_private.post_journal('pos_refund',r.id,'رد نقدي من الصندوق الأصلي',auth.uid(),jsonb_build_array(jsonb_build_object('account','2210','debit',s.revenue_yer,'credit',0),jsonb_build_object('account',a.control_code,'debit',0,'credit',s.revenue_yer)));
 insert into overback_private.finance_subledger_lines(journal_id,line_no,subaccount_id,currency_code,original_amount,rate_id,yer_per_unit,amount_yer)
 values(jid,2,a.id,s.currency_code,s.amount,original.rate_id,original.yer_per_unit,s.revenue_yer);
 insert into overback_private.pos_return_payouts(return_id,actor_id,note,journal_id) values(r.id,auth.uid(),why,jid);
 return 'refunded';
end $fn$;
create function overback_private.pos_return_status(p_sale uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
begin
 if not overback_private.order_manager() then raise exception 'pos_return_denied' using errcode='42501';end if;
 return (select jsonb_build_object('sale_id',s.id,'return_id',r.id,'status',case when p.return_id is not null then 'refunded' when r.id is not null then 'received' else 'none' end,'amount',s.amount::text,'currency',s.currency_code,'restock',r.restock,'cash_label',case when overback_private.pos_return_manager() then a.label end)
 from overback_private.pos_sales s join overback_private.finance_subaccounts a on a.id=s.cash_account_id
 left join overback_private.pos_returns r on r.sale_id=s.id left join overback_private.pos_return_payouts p on p.return_id=r.id where s.id=p_sale);
end $fn$;
revoke all on function overback_private.receive_pos_return(uuid,boolean,text) from public,anon,authenticated;
grant execute on function overback_private.receive_pos_return(uuid,boolean,text) to authenticated;
create function public.overback_receive_pos_return(p_sale uuid,p_restock boolean,p_note text) returns uuid language sql volatile security invoker set search_path='' as $fn$ select overback_private.receive_pos_return(p_sale,p_restock,p_note) $fn$;
revoke all on function public.overback_receive_pos_return(uuid,boolean,text) from public,anon,authenticated;
grant execute on function public.overback_receive_pos_return(uuid,boolean,text) to authenticated;
revoke all on function overback_private.pay_pos_return(uuid,text) from public,anon,authenticated;
grant execute on function overback_private.pay_pos_return(uuid,text) to authenticated;
create function public.overback_pay_pos_return(p_sale uuid,p_note text) returns text language sql volatile security invoker set search_path='' as $fn$ select overback_private.pay_pos_return(p_sale,p_note) $fn$;
revoke all on function public.overback_pay_pos_return(uuid,text) from public,anon,authenticated;
grant execute on function public.overback_pay_pos_return(uuid,text) to authenticated;
revoke all on function overback_private.pos_return_status(uuid) from public,anon,authenticated;
grant execute on function overback_private.pos_return_status(uuid) to authenticated;
create function public.overback_pos_return_status(p_sale uuid) returns jsonb language sql stable security invoker set search_path='' as $fn$ select overback_private.pos_return_status(p_sale) $fn$;
revoke all on function public.overback_pos_return_status(uuid) from public,anon,authenticated;
grant execute on function public.overback_pos_return_status(uuid) to authenticated;
