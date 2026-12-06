-- Stage 13A candidate: complete delivered merchandise return, separate inspection and refund.
-- Default deny unless a product/category policy explicitly enables the return.
-- No invented balances; no external transfer initiated. Posted refunds record actual disbursements.
insert into overback_private.ledger_accounts(code,name_ar,class) values('2210','مبالغ مستحقة للرد إلى العملاء','liability');
alter table public.inventory_movements drop constraint inventory_movements_kind_check;
alter table public.inventory_movements add constraint inventory_movements_kind_check check(kind in ('receipt','stocktake','damage','order_issue','order_return','pos_sale','customer_return'));
create table overback_private.return_policies(
 id uuid primary key default gen_random_uuid(),
 product_id uuid unique references public.catalog_products(id),
 category_id uuid unique references public.catalog_categories(id),
 allowed boolean not null,
 days integer not null check(days between 0 and 90),
 refund_delivery boolean not null default false,
 updated_by uuid not null,updated_at timestamptz not null default clock_timestamp(),
 check((product_id is null)<>(category_id is null)),check(not allowed or days>0)
);
create table overback_private.customer_returns(
 id uuid primary key,order_id uuid not null unique references public.customer_orders(id),
 requested_by uuid not null,reason text not null check(char_length(reason) between 3 and 500),
 currency_code text not null references public.currencies(code),
 refund_amount numeric(26,2) not null check(refund_amount>0),
 refund_yer numeric(26,6) not null check(refund_yer>0),
 products_yer numeric(26,6) not null check(products_yer>0),
 delivery_yer numeric(26,6) not null check(delivery_yer>=0),
 rate_id uuid references overback_private.exchange_rate_history(id),rate numeric(24,8) not null check(rate>0),
 policy_snapshot jsonb not null,created_at timestamptz not null default clock_timestamp(),
 check(refund_yer=products_yer+delivery_yer),check(round(refund_amount*rate,6)=refund_yer)
);
create table overback_private.return_reviews(
 return_id uuid primary key references overback_private.customer_returns(id),
 approved boolean not null,actor_id uuid not null,note text not null check(char_length(note) between 3 and 500),created_at timestamptz not null default clock_timestamp()
);
create table overback_private.return_inspections(
 return_id uuid primary key references overback_private.customer_returns(id),
 restock boolean not null,actor_id uuid not null,note text not null check(char_length(note) between 3 and 500),
 cost_restored_yer numeric(26,6) not null check(cost_restored_yer>=0),
 journal_id uuid not null unique references overback_private.ledger_journals(id),created_at timestamptz not null default clock_timestamp(),
 check(restock or cost_restored_yer=0)
);
create table overback_private.return_refunds(
 return_id uuid primary key references overback_private.customer_returns(id),
 account_id uuid not null references overback_private.finance_subaccounts(id),
 actor_id uuid not null,reference text not null check(char_length(reference) between 3 and 120),
 note text not null check(char_length(note) between 3 and 500),
 journal_id uuid not null unique references overback_private.ledger_journals(id),created_at timestamptz not null default clock_timestamp()
);
create unique index return_refund_reference_unique on overback_private.return_refunds(account_id,lower(reference));
do $fn$ declare t text;begin
 foreach t in array array['return_policies','customer_returns','return_reviews','return_inspections','return_refunds'] loop
  execute format('alter table overback_private.%I enable row level security',t);
  execute format('revoke all on overback_private.%I from public,anon,authenticated',t);
  if t<>'return_policies' then execute format('create trigger %I before update or delete on overback_private.%I for each row execute function overback_private.ledger_immutable()',t||'_immutable',t);end if;
 end loop;
end $fn$;
create index customer_returns_created on overback_private.customer_returns(created_at desc,id desc);
create function overback_private.save_return_policy(p_kind text,p_target uuid,p_allowed boolean,p_days integer,p_delivery boolean)
returns uuid language plpgsql volatile security definer set search_path='' as $fn$
declare k uuid;
begin
 if not overback_private.order_manager() or not exists(select 1 from public.staff_memberships where user_id=auth.uid() and active and role in ('owner','admin')) then raise exception 'return_policy_access_denied' using errcode='42501';end if;
 if p_kind is null or p_kind not in ('product','category') or p_target is null or p_allowed is null or p_days is null or p_days not between 0 and 90 or (p_allowed and p_days=0) or p_delivery is null then raise exception 'invalid_return_policy' using errcode='22023';end if;
 perform pg_advisory_xact_lock(994116);
 if p_kind='product' then
  insert into overback_private.return_policies(product_id,allowed,days,refund_delivery,updated_by) values(p_target,p_allowed,p_days,p_delivery,auth.uid())
  on conflict(product_id) do update set allowed=excluded.allowed,days=excluded.days,refund_delivery=excluded.refund_delivery,updated_by=auth.uid(),updated_at=clock_timestamp() returning id into k;
 else
  insert into overback_private.return_policies(category_id,allowed,days,refund_delivery,updated_by) values(p_target,p_allowed,p_days,p_delivery,auth.uid())
  on conflict(category_id) do update set allowed=excluded.allowed,days=excluded.days,refund_delivery=excluded.refund_delivery,updated_by=auth.uid(),updated_at=clock_timestamp() returning id into k;
 end if;return k;
end $fn$;
create function overback_private.request_customer_return(p_id uuid,p_order uuid,p_reason text)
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
  if r.id=p_id and r.order_id=p_order and r.requested_by=auth.uid() and r.reason=why then return r.id;end if;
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
create function overback_private.review_customer_return(p_id uuid,p_approve boolean,p_note text)
returns text language plpgsql volatile security definer set search_path='' as $fn$
declare r overback_private.customer_returns%rowtype;x overback_private.return_reviews%rowtype;why text:=btrim(p_note);
begin
 if not overback_private.order_manager() then raise exception 'return_review_denied' using errcode='42501';end if;
 if p_approve is null or why is null or char_length(why) not between 3 and 500 then raise exception 'invalid_return_review' using errcode='22023';end if;
 perform overback_private.require_commercial_accounting();
 select * into r from overback_private.customer_returns where id=p_id for update;
 if not found then raise exception 'return_unavailable' using errcode='22023';end if;
 select * into x from overback_private.return_reviews where return_id=p_id;
 if found then
  if x.approved is distinct from p_approve or x.note is distinct from why then raise exception 'return_review_conflict' using errcode='22023';end if;
 else insert into overback_private.return_reviews(return_id,approved,actor_id,note) values(p_id,p_approve,auth.uid(),why);end if;
 return case when p_approve then 'approved' else 'rejected' end;
end $fn$;
create function overback_private.inspect_customer_return(p_id uuid,p_restock boolean,p_note text)
returns text language plpgsql volatile security definer set search_path='' as $fn$
declare r overback_private.customer_returns%rowtype;x overback_private.return_inspections%rowtype;o public.customer_orders%rowtype;
 v uuid;item record;cost numeric:=0;why text:=btrim(p_note);lines jsonb;jid uuid;
begin
 if not overback_private.inventory_manager() then raise exception 'return_inspection_denied' using errcode='42501';end if;
 if p_restock is null or why is null or char_length(why) not between 3 and 500 then raise exception 'invalid_return_inspection' using errcode='22023';end if;
 perform overback_private.require_commercial_accounting();
 select * into r from overback_private.customer_returns where id=p_id for update;
 if not found then raise exception 'return_unavailable' using errcode='22023';end if;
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
create function overback_private.refund_customer_return(p_id uuid,p_account uuid,p_reference text,p_note text)
returns text language plpgsql volatile security definer set search_path='' as $fn$
declare r overback_private.customer_returns%rowtype;x overback_private.return_refunds%rowtype;a overback_private.finance_subaccounts%rowtype;
 o public.customer_orders%rowtype;bal record;ref text:=btrim(p_reference);why text:=btrim(p_note);jid uuid;source_account uuid;
begin
 if not overback_private.payment_manager() then raise exception 'return_refund_denied' using errcode='42501';end if;
 if p_account is null or ref is null or char_length(ref) not between 3 and 120 or why is null or char_length(why) not between 3 and 500 then raise exception 'invalid_return_refund' using errcode='22023';end if;
 perform overback_private.require_commercial_accounting();
 select * into r from overback_private.customer_returns where id=p_id for update;
 if not found then raise exception 'return_unavailable' using errcode='22023';end if;
 select * into x from overback_private.return_refunds where return_id=p_id;
 if found then
  if x.account_id is distinct from p_account or x.reference is distinct from ref or x.note is distinct from why then raise exception 'return_refund_conflict' using errcode='22023';end if;
  return 'refunded';
 end if;
 if not exists(select 1 from overback_private.return_inspections where return_id=p_id) then raise exception 'return_not_received' using errcode='22023';end if;
 select * into strict o from public.customer_orders where id=r.order_id;
 -- Only refund funds already collected by the merchant, from the original account.
 if o.payment_method='cash_on_delivery' then
  select subaccount_id into source_account from overback_private.courier_settlement_postings where order_id=o.id;
 else
  select s.subaccount_id into source_account from overback_private.ledger_journals j join overback_private.finance_subledger_lines s on s.journal_id=j.id and s.line_no=1 where j.source_type='verified_transfer' and j.source_id=o.id and j.reversal_of is null;
 end if;
 if source_account is distinct from p_account then raise exception 'return_original_account_required' using errcode='22023';end if;
 select * into a from overback_private.finance_subaccounts where id=p_account;
 if not found or a.kind not in ('cash','bank','wallet') or a.currency_code<>r.currency_code or overback_private.finance_account_state(a.id)<>'active' then raise exception 'return_account_unavailable' using errcode='22023';end if;
 select * into strict bal from overback_private.finance_account_balance(a.id);
 if bal.original_balance<r.refund_amount or bal.balance_yer<r.refund_yer then raise exception 'return_insufficient_account_balance' using errcode='22023';end if;
 jid:=overback_private.post_journal('customer_refund',p_id,'تسجيل استرداد مدفوع للعميل',auth.uid(),jsonb_build_array(jsonb_build_object('account','2210','debit',r.refund_yer,'credit',0),jsonb_build_object('account',a.control_code,'debit',0,'credit',r.refund_yer)));
 insert into overback_private.finance_subledger_lines(journal_id,line_no,subaccount_id,currency_code,original_amount,rate_id,yer_per_unit,amount_yer)
 values(jid,2,a.id,r.currency_code,r.refund_amount,r.rate_id,r.rate,r.refund_yer);
 insert into overback_private.return_refunds(return_id,account_id,actor_id,reference,note,journal_id) values(p_id,a.id,auth.uid(),ref,why,jid);
 return 'refunded';
end $fn$;
create function overback_private.customer_return_queue(p_page integer,p_mine boolean)
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
begin
 if p_page is null or p_page not between 0 and 10000 or p_mine is null then raise exception 'invalid_return_page' using errcode='22023';end if;
 if p_mine then
  if not overback_private.checkout_customer() then raise exception 'return_access_denied' using errcode='42501';end if;
 elsif not (overback_private.order_manager() or overback_private.inventory_manager() or overback_private.payment_manager()) then raise exception 'return_access_denied' using errcode='42501';end if;
 return coalesce((select jsonb_agg(to_jsonb(q) order by q.created_at desc,q.id desc) from (
 select r.id,r.order_id,r.reason,r.currency_code,r.refund_amount::text as refund_amount,r.created_at,
 case when f.return_id is not null then 'refunded' when i.return_id is not null then 'received' when w.approved then 'approved' when w.approved=false then 'rejected' else 'requested' end as status,
 i.restock,case when not p_mine and overback_private.payment_manager() then case when o.payment_method='cash_on_delivery' then sp.subaccount_id else vs.subaccount_id end end as refund_account_id
 from overback_private.customer_returns r join public.customer_orders o on o.id=r.order_id
 left join overback_private.return_reviews w on w.return_id=r.id left join overback_private.return_inspections i on i.return_id=r.id left join overback_private.return_refunds f on f.return_id=r.id
 left join overback_private.courier_settlement_postings sp on sp.order_id=o.id
 left join overback_private.ledger_journals j on j.source_type='verified_transfer' and j.source_id=o.id
 left join overback_private.finance_subledger_lines vs on vs.journal_id=j.id and vs.line_no=1
 where not p_mine or o.customer_id=auth.uid() order by r.created_at desc,r.id desc limit 21 offset p_page*20
 )q),'[]'::jsonb);
end $fn$;
revoke all on function overback_private.save_return_policy(text,uuid,boolean,integer,boolean) from public,anon,authenticated;
grant execute on function overback_private.save_return_policy(text,uuid,boolean,integer,boolean) to authenticated;
create function public.overback_save_return_policy(p_kind text,p_target uuid,p_allowed boolean,p_days integer,p_delivery boolean)
returns uuid language sql volatile security invoker set search_path='' as $fn$ select overback_private.save_return_policy(p_kind,p_target,p_allowed,p_days,p_delivery) $fn$;
revoke all on function public.overback_save_return_policy(text,uuid,boolean,integer,boolean) from public,anon,authenticated;
grant execute on function public.overback_save_return_policy(text,uuid,boolean,integer,boolean) to authenticated;
revoke all on function overback_private.request_customer_return(uuid,uuid,text) from public,anon,authenticated;
grant execute on function overback_private.request_customer_return(uuid,uuid,text) to authenticated;
create function public.overback_request_customer_return(p_id uuid,p_order uuid,p_reason text)
returns uuid language sql volatile security invoker set search_path='' as $fn$ select overback_private.request_customer_return(p_id,p_order,p_reason) $fn$;
revoke all on function public.overback_request_customer_return(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.overback_request_customer_return(uuid,uuid,text) to authenticated;
revoke all on function overback_private.review_customer_return(uuid,boolean,text) from public,anon,authenticated;
grant execute on function overback_private.review_customer_return(uuid,boolean,text) to authenticated;
create function public.overback_review_customer_return(p_id uuid,p_approve boolean,p_note text)
returns text language sql volatile security invoker set search_path='' as $fn$ select overback_private.review_customer_return(p_id,p_approve,p_note) $fn$;
revoke all on function public.overback_review_customer_return(uuid,boolean,text) from public,anon,authenticated;
grant execute on function public.overback_review_customer_return(uuid,boolean,text) to authenticated;
revoke all on function overback_private.inspect_customer_return(uuid,boolean,text) from public,anon,authenticated;
grant execute on function overback_private.inspect_customer_return(uuid,boolean,text) to authenticated;
create function public.overback_inspect_customer_return(p_id uuid,p_restock boolean,p_note text)
returns text language sql volatile security invoker set search_path='' as $fn$ select overback_private.inspect_customer_return(p_id,p_restock,p_note) $fn$;
revoke all on function public.overback_inspect_customer_return(uuid,boolean,text) from public,anon,authenticated;
grant execute on function public.overback_inspect_customer_return(uuid,boolean,text) to authenticated;
revoke all on function overback_private.refund_customer_return(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function overback_private.refund_customer_return(uuid,uuid,text,text) to authenticated;
create function public.overback_refund_customer_return(p_id uuid,p_account uuid,p_reference text,p_note text)
returns text language sql volatile security invoker set search_path='' as $fn$ select overback_private.refund_customer_return(p_id,p_account,p_reference,p_note) $fn$;
revoke all on function public.overback_refund_customer_return(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.overback_refund_customer_return(uuid,uuid,text,text) to authenticated;
revoke all on function overback_private.customer_return_queue(integer,boolean) from public,anon,authenticated;
grant execute on function overback_private.customer_return_queue(integer,boolean) to authenticated;
create function public.overback_customer_return_queue(p_page integer,p_mine boolean)
returns jsonb language sql stable security invoker set search_path='' as $fn$ select overback_private.customer_return_queue(p_page,p_mine) $fn$;
revoke all on function public.overback_customer_return_queue(integer,boolean) from public,anon,authenticated;
grant execute on function public.overback_customer_return_queue(integer,boolean) to authenticated;
