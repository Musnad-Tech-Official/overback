-- Actual paid expenses only. No drafts, user-selected ledger codes, backdating or deletions.
insert into overback_private.ledger_accounts(code,name_ar,class)
values ('5300','مصروفات التشغيل','expense');

create table overback_private.expense_vouchers (
 request_id uuid primary key,
 journal_id uuid not null unique references overback_private.ledger_journals(id),
 account_id uuid not null references overback_private.finance_subaccounts(id),
 amount numeric(14,2) not null check (amount>0),
 category text not null check (category in ('rent','salary','power','delivery','maintenance','other')),
 reason text not null check (char_length(reason) between 3 and 250),
 actor_id uuid not null,
 reverses uuid unique references overback_private.expense_vouchers(request_id),
 check (reverses is distinct from request_id)
);
alter table overback_private.expense_vouchers enable row level security;
revoke all on overback_private.expense_vouchers from public,anon,authenticated;
create trigger voucher_immutable before update or delete on overback_private.expense_vouchers
 for each row execute function overback_private.ledger_immutable();

create function overback_private.owner_expenses(p_input jsonb)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare
 actor uuid:=auth.uid(); op text:=p_input->>'action'; page_num integer;
 req uuid; account uuid; original uuid; journal uuid; old_journal uuid;
 note text:=btrim(p_input->>'reason'); cat text:=p_input->>'category'; value_yer numeric(14,2);
 prior overback_private.expense_vouchers%rowtype; acct overback_private.finance_subaccounts%rowtype;
begin
 if actor is null or not overback_private.payment_manager() or not exists(
  select from public.staff_memberships where user_id=actor and active and role='owner'
 ) then raise exception 'owner_required' using errcode='42501';end if;
 if not exists(select from overback_private.accounting_cutover) then raise exception 'accounting_required'; end if;
 if op='list' then
  page_num:=coalesce((p_input->>'page')::integer,0);
  if page_num not between 0 and 10000 then raise exception 'invalid_page';end if;
  return jsonb_build_object(
   'accounts',coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'label',a.label,'balance',b.original_balance::text) order by a.label,a.id)
    from overback_private.finance_subaccounts a cross join lateral overback_private.finance_account_balance(a.id) b
    where a.kind in ('cash','bank','wallet') and a.currency_code='YER' and overback_private.finance_account_state(a.id)='active'),'[]'::jsonb),
   'rows',coalesce((select jsonb_agg(to_jsonb(q) order by q.created_at desc,q.id) from (
    select e.request_id as id,e.amount::text as amount,e.category,e.reason,a.label,j.created_at,
           j.business_date as day,r.reason as reversal_reason,x.business_date as reversed_on
    from overback_private.expense_vouchers e join overback_private.finance_subaccounts a on a.id=e.account_id
    join overback_private.ledger_journals j on j.id=e.journal_id
    left join overback_private.expense_vouchers r on r.reverses=e.request_id
    left join overback_private.ledger_journals x on x.id=r.journal_id
    where e.reverses is null order by j.created_at desc,e.request_id limit 21 offset page_num*20
   )q),'[]'::jsonb));
 end if;
 if op is null or op not in ('pay','reverse') or note is null or char_length(note) not between 3 and 250
 or jsonb_typeof(p_input) is distinct from 'object' then raise exception 'invalid_expense';end if;
 req:=(p_input->>'request')::uuid;
 if req is null then raise exception 'invalid_expense';end if;
 -- Use the same serialization boundary as finance account transitions and payments.
 perform pg_advisory_xact_lock(994116);
 if op='reverse' then
  original:=(p_input->>'original')::uuid;
  select * into prior from overback_private.expense_vouchers where request_id=original and reverses is null;
  if not found or req=original then raise exception 'invalid_original';end if;
  value_yer:=prior.amount;cat:=prior.category;account:=prior.account_id;old_journal:=prior.journal_id;
 else
  if coalesce(p_input->>'amount','') !~ '^[0-9]{1,12}([.][0-9]{1,2})?$' or cat is null or cat not in ('rent','salary','power','delivery','maintenance','other') then raise exception 'invalid_expense';end if;
  value_yer:=(p_input->>'amount')::numeric;account:=(p_input->>'account')::uuid;
  if value_yer<=0 or account is null then raise exception 'invalid_expense';end if;
 end if;
 select * into prior from overback_private.expense_vouchers where request_id=req;
 if found then
  if (prior.actor_id,prior.account_id,prior.amount,prior.category,prior.reason,prior.reverses)
    is distinct from (actor,account,value_yer,cat,note,original) then raise exception 'expense_conflict';end if;
  return jsonb_build_object('id',req);
 end if;
 if original is not null and exists(select from overback_private.expense_vouchers where reverses=original) then raise exception 'expense_reversed';end if;
 select * into acct from overback_private.finance_subaccounts where id=account and currency_code='YER' and kind in ('cash','bank','wallet');
 if not found or overback_private.finance_account_state(account)<>'active' then raise exception 'account_unavailable';end if;
 if op='pay' and (select original_balance from overback_private.finance_account_balance(account))<value_yer then raise exception 'insufficient_balance';end if;
 journal:=overback_private.post_journal(case when op='pay' then 'operating_expense' else 'expense_reversal' end,
  req,case when op='pay' then 'سند مصروف تشغيل' else 'عكس مصروف تشغيل' end,actor,
  jsonb_build_array(
   jsonb_build_object('account','5300','debit',case when op='pay' then value_yer else 0 end,'credit',case when op='reverse' then value_yer else 0 end),
   jsonb_build_object('account',acct.control_code,'debit',case when op='reverse' then value_yer else 0 end,'credit',case when op='pay' then value_yer else 0 end)
  ),old_journal);
 insert into overback_private.finance_subledger_lines(journal_id,line_no,subaccount_id,currency_code,original_amount,rate_id,yer_per_unit,amount_yer)
 values(journal,2,account,'YER',value_yer,null,1,value_yer);
 insert into overback_private.expense_vouchers(request_id,journal_id,account_id,amount,category,reason,actor_id,reverses)
 values(req,journal,account,value_yer,cat,note,actor,original);
 return jsonb_build_object('id',req);
end $fn$;
revoke all on function overback_private.owner_expenses(jsonb) from public,anon,authenticated;
grant execute on function overback_private.owner_expenses(jsonb) to authenticated;
create function public.overback_owner_expenses(p_input jsonb)
returns jsonb language sql security invoker set search_path='' as $fn$
 select overback_private.owner_expenses(p_input)
$fn$;
revoke all on function public.overback_owner_expenses(jsonb) from public,anon,authenticated;
grant execute on function public.overback_owner_expenses(jsonb) to authenticated;
