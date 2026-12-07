-- Confirmed physical supplier return and verified supplier credit, no money transfer.
-- Apply after commercial inventory movement kinds and accounting integration.
alter table public.inventory_movements drop constraint inventory_movements_kind_check;
alter table public.inventory_movements add constraint inventory_movements_kind_check check(kind in ('receipt','stocktake','damage','order_issue','order_return','pos_sale','customer_return','supplier_return'));
create table overback_private.supplier_returns(
 id uuid primary key,receipt_id uuid not null references public.purchase_receipts(id) on delete restrict,
 lot_id uuid not null references public.inventory_lots(id) on delete restrict,
 supplier_id uuid not null references public.inventory_suppliers(id) on delete restrict,
 quantity integer not null check(quantity between 1 and 1000000),
 expected_quantity bigint not null check(expected_quantity between 1 and 1000000000),
 credit_reference text not null check(char_length(btrim(credit_reference)) between 1 and 120),
 reason text not null check(char_length(btrim(reason)) between 3 and 500),
 credit_yer numeric(26,6) not null check(credit_yer>0),stock_cost_yer numeric(26,6) not null check(stock_cost_yer>=0),
 journal_id uuid not null unique references overback_private.ledger_journals(id) on delete restrict,
 actor_id uuid not null,created_at timestamptz not null default clock_timestamp(),
 unique(supplier_id,credit_reference)
);
alter table overback_private.supplier_returns enable row level security;
revoke all on overback_private.supplier_returns from public,anon,authenticated;
create index supplier_return_receipt_idx on overback_private.supplier_returns(receipt_id,created_at desc,id);
create index supplier_return_lot_idx on overback_private.supplier_returns(lot_id);
create trigger supplier_returns_immutable before update or delete on overback_private.supplier_returns for each row execute function overback_private.ledger_immutable();
create function overback_private.post_supplier_return(p_id uuid,p_receipt uuid,p_lot uuid,p_qty integer,p_expected text,p_reference text,p_reason text)
returns uuid language plpgsql security definer set search_path='' as $fn$
declare actor uuid:=auth.uid(); prior overback_private.supplier_returns%rowtype; r public.purchase_receipts%rowtype;
 l public.inventory_lots%rowtype; b public.inventory_balances%rowtype; v uuid; aid uuid; payable numeric; credit numeric; cost numeric; journal uuid; entries jsonb; returned bigint;
begin
 if not overback_private.inventory_manager() or not exists(select 1 from public.staff_memberships where user_id=actor and active and role in ('owner','admin')) then raise exception 'supplier_return_denied' using errcode='42501';end if;
 if current_setting('transaction_isolation')<>'read committed' then raise exception 'return_requires_read_committed' using errcode='25000';end if;
 if p_id is null or p_receipt is null or p_lot is null or p_qty is null or p_qty not between 1 and 1000000 or coalesce(p_expected,'') !~ '^[0-9]{1,10}$' or coalesce(char_length(btrim(p_reference)),0) not between 1 and 120 or coalesce(char_length(btrim(p_reason)),0) not between 3 and 500 then raise exception 'invalid_supplier_return' using errcode='22023';end if;
 perform pg_advisory_xact_lock(994116);
 select * into prior from overback_private.supplier_returns where id=p_id;
 if found then
  if prior.actor_id<>actor or prior.receipt_id<>p_receipt or prior.lot_id<>p_lot or prior.quantity<>p_qty or prior.expected_quantity<>p_expected::bigint or prior.credit_reference<>btrim(p_reference) or prior.reason<>btrim(p_reason) then raise exception 'supplier_return_conflict' using errcode='22023';end if;
  return p_id;
 end if;
 if not exists(select 1 from overback_private.accounting_cutover) then raise exception 'accounting_not_enabled' using errcode='22023';end if;
 select * into r from public.purchase_receipts where id=p_receipt;
 if not found then raise exception 'receipt_unavailable' using errcode='22023';end if;
 select variant_id into v from public.inventory_lots where id=p_lot and receipt_id=p_receipt;
 if not found then raise exception 'lot_unavailable' using errcode='22023';end if;
 -- Only receipts posted in accounting can be credited automatically.
 select s.subaccount_id into aid from overback_private.ledger_journals j join overback_private.finance_subledger_lines s on s.journal_id=j.id and s.line_no=2 join overback_private.finance_subaccounts a on a.id=s.subaccount_id
 where j.source_type='inventory_receipt' and j.source_id=r.id and j.reversal_of is null and a.supplier_id=r.supplier_id and a.kind='supplier' and a.currency_code='YER';
 if aid is null or overback_private.finance_account_state(aid)<>'active' then raise exception 'supplier_receipt_accounting_required' using errcode='22023';end if;
 select balance_yer into payable from overback_private.finance_account_balance(aid);
 select * into strict b from public.inventory_balances where variant_id=v for update;
 select * into strict l from public.inventory_lots where id=p_lot for update;
 if l.quantity<>p_expected::bigint then raise exception 'stale_return_quantity' using errcode='40001';end if;
 select coalesce(sum(quantity),0) into returned from overback_private.supplier_returns where lot_id=l.id;
 if p_qty>l.quantity or returned+p_qty>l.received_quantity or l.quantity-p_qty<overback_private.held_quantity(l.id) or b.quantity<p_qty or b.quantity<>(select coalesce(sum(quantity),0) from public.inventory_lots where variant_id=v) then raise exception 'supplier_return_stock_unavailable' using errcode='22023';end if;
 credit:=p_qty*l.acquisition_unit_cost_yer;
 if payable+credit>0 then raise exception 'supplier_credit_exceeds_payable' using errcode='22023';end if;
 cost:=case when p_qty=b.quantity then b.stock_value_yer else round(p_qty*b.stock_value_yer/b.quantity,6) end;
 -- Exact purchase credit, moving average stock reduction; difference uses inventory variance account.
 entries:=jsonb_build_array(jsonb_build_object('account','2100','debit',credit,'credit',0));
 if cost>0 then entries:=entries||jsonb_build_array(jsonb_build_object('account','1200','debit',0,'credit',cost));end if;
 if cost>credit then entries:=entries||jsonb_build_array(jsonb_build_object('account','5200','debit',cost-credit,'credit',0));
 elsif credit>cost then entries:=entries||jsonb_build_array(jsonb_build_object('account','5200','debit',0,'credit',credit-cost));end if;
 journal:=overback_private.post_journal('supplier_return',p_id,'مرتجع مشتريات مؤكد من المورد',actor,entries);
 insert into overback_private.finance_subledger_lines(journal_id,line_no,subaccount_id,currency_code,original_amount,rate_id,yer_per_unit,amount_yer) values(journal,1,aid,'YER',credit,null,1,credit);
 insert into overback_private.supplier_returns(id,receipt_id,lot_id,supplier_id,quantity,expected_quantity,credit_reference,reason,credit_yer,stock_cost_yer,journal_id,actor_id)
 values(p_id,r.id,l.id,r.supplier_id,p_qty,p_expected::bigint,btrim(p_reference),btrim(p_reason),credit,cost,journal,actor);
 update public.inventory_lots set quantity=quantity-p_qty where id=l.id;
 update public.inventory_balances set quantity=quantity-p_qty,stock_value_yer=stock_value_yer-cost,updated_at=clock_timestamp() where variant_id=v;
 insert into public.inventory_movements(variant_id,lot_id,receipt_id,kind,quantity_delta,value_delta_yer,reason,actor_id,request_id)
 values(v,l.id,r.id,'supplier_return',-p_qty,-cost,btrim(p_reason),actor,p_id);
 return p_id;
end $fn$;
create function public.overback_post_supplier_return(p_id uuid,p_receipt uuid,p_lot uuid,p_qty integer,p_expected text,p_reference text,p_reason text)
returns uuid language sql security invoker set search_path='' as $fn$ select overback_private.post_supplier_return(p_id,p_receipt,p_lot,p_qty,p_expected,p_reference,p_reason) $fn$;
create function overback_private.supplier_return_page(p_receipt uuid,p_page integer)
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
begin
 if not overback_private.inventory_manager() then raise exception 'inventory_access_denied' using errcode='42501';end if;
 if p_receipt is null or p_page is null or p_page not between 0 and 10000 then raise exception 'invalid_page' using errcode='22023';end if;
 return jsonb_build_object('enabled',exists(select 1 from overback_private.accounting_cutover),'rows',coalesce((select jsonb_agg(to_jsonb(q) order by q.created_at desc,q.id desc) from (select r.id,r.lot_id,l.lot_code,r.quantity::text,r.credit_reference,r.reason,r.credit_yer::text,r.stock_cost_yer::text,r.created_at from overback_private.supplier_returns r join public.inventory_lots l on l.id=r.lot_id where r.receipt_id=p_receipt order by r.created_at desc,r.id desc limit 21 offset p_page*20)q),'[]'::jsonb));
end $fn$;
create function public.overback_supplier_return_page(p_receipt uuid,p_page integer default 0)
returns jsonb language sql stable security invoker set search_path='' as $fn$ select overback_private.supplier_return_page(p_receipt,p_page) $fn$;
revoke all on function overback_private.post_supplier_return(uuid,uuid,uuid,integer,text,text,text),public.overback_post_supplier_return(uuid,uuid,uuid,integer,text,text,text),overback_private.supplier_return_page(uuid,integer),public.overback_supplier_return_page(uuid,integer) from public,anon,authenticated;
grant execute on function overback_private.post_supplier_return(uuid,uuid,uuid,integer,text,text,text),public.overback_post_supplier_return(uuid,uuid,uuid,integer,text,text,text),overback_private.supplier_return_page(uuid,integer),public.overback_supplier_return_page(uuid,integer) to authenticated;
