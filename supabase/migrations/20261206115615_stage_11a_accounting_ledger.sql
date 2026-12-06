-- Stage 11A: private double-entry core. YER functional currency, 6-decimal cost precision.
-- System chart definitions are configuration, not opening balances.
-- No transaction or historic purchase is posted merely by applying this migration.
create table overback_private.ledger_accounts(
 code text primary key check(code ~ '^[0-9]{4}$'),
 name_ar text not null,
 class text not null check(class in ('asset','liability','equity','revenue','expense'))
);
insert into overback_private.ledger_accounts(code,name_ar,class) values
 ('1100','الصندوق','asset'),
 ('1110','حسابات البنوك والمحافظ — رقابي','asset'),
 ('1120','عهد المندوبين','asset'),
 ('1200','المخزون','asset'),
 ('1210','بضاعة مع المندوبين','asset'),
 ('2100','ذمم الموردين','liability'),
 ('2200','دفعات العملاء المقدمة','liability'),
 ('3100','الأرصدة الافتتاحية','equity'),
 ('4100','إيرادات المبيعات','revenue'),
 ('4110','إيرادات التوصيل','revenue'),
 ('5100','تكلفة البضاعة المباعة','expense'),
 ('5200','فروقات وتالف المخزون','expense');
create table overback_private.ledger_journals(
 id uuid primary key default gen_random_uuid(),
 source_type text not null check(source_type ~ '^[a-z][a-z0-9_]{2,63}$'),
 source_id uuid not null,
 description text not null check(char_length(btrim(description)) between 3 and 500),
 actor_id uuid not null,
 business_date date not null default ((clock_timestamp() at time zone 'Asia/Aden')::date),
 created_at timestamptz not null default clock_timestamp(),
 line_count integer not null check(line_count between 2 and 200),
 total_yer numeric(26,6) not null check(total_yer>0),
 reversal_of uuid unique references overback_private.ledger_journals(id) on delete restrict,
 unique(source_type,source_id),
 check(reversal_of is distinct from id)
);
create table overback_private.ledger_lines(
 journal_id uuid not null references overback_private.ledger_journals(id) on delete restrict,
 line_no integer not null check(line_no between 1 and 200),
 account_code text not null references overback_private.ledger_accounts(code) on delete restrict,
 debit_yer numeric(26,6) not null check(debit_yer>=0),
 credit_yer numeric(26,6) not null check(credit_yer>=0),
 primary key(journal_id,line_no),
 check((debit_yer>0 and credit_yer=0) or (credit_yer>0 and debit_yer=0))
);
create index ledger_lines_account on overback_private.ledger_lines(account_code,journal_id);
create index ledger_journals_date on overback_private.ledger_journals(business_date,id);
alter table overback_private.ledger_accounts enable row level security;
alter table overback_private.ledger_journals enable row level security;
alter table overback_private.ledger_lines enable row level security;
revoke all on overback_private.ledger_accounts,overback_private.ledger_journals,overback_private.ledger_lines from public,anon,authenticated;

-- Immutable posted journal and line records. Corrections append a reversing journal.
create function overback_private.ledger_immutable()
returns trigger language plpgsql set search_path='' as $fn$
begin raise exception 'posted_journal_immutable' using errcode='55000';end $fn$;
revoke all on function overback_private.ledger_immutable() from public,anon,authenticated;
create trigger ledger_journals_immutable before update or delete on overback_private.ledger_journals for each row execute function overback_private.ledger_immutable();
create trigger ledger_lines_immutable before update or delete on overback_private.ledger_lines for each row execute function overback_private.ledger_immutable();
-- Defense in depth: even a privileged caller cannot commit an incomplete/unbalanced journal.
create function overback_private.assert_ledger_balance()
returns trigger language plpgsql set search_path='' as $fn$
declare jid uuid; expected overback_private.ledger_journals%rowtype; n bigint; d numeric;c numeric; first_line int;last_line int;
begin
 if TG_TABLE_NAME='ledger_journals' then jid:=new.id;else jid:=new.journal_id;end if;
 select * into strict expected from overback_private.ledger_journals where id=jid;
 select count(*),coalesce(sum(debit_yer),0),coalesce(sum(credit_yer),0),min(line_no),max(line_no) into n,d,c,first_line,last_line from overback_private.ledger_lines where journal_id=jid;
 if n<>expected.line_count or d<>expected.total_yer or c<>expected.total_yer or first_line<>1 or last_line<>expected.line_count then raise exception 'unbalanced_or_incomplete_journal' using errcode='23514';end if;
 return null;
end $fn$;
revoke all on function overback_private.assert_ledger_balance() from public,anon,authenticated;
create constraint trigger ledger_header_balance after insert on overback_private.ledger_journals deferrable initially deferred for each row execute function overback_private.assert_ledger_balance();
create constraint trigger ledger_line_balance after insert on overback_private.ledger_lines deferrable initially deferred for each row execute function overback_private.assert_ledger_balance();

-- Internal-only; business-event triggers will derive the accounts and amounts from authoritative rows.
-- Never expose an arbitrary posting RPC or trust amounts supplied by a client.
create function overback_private.post_journal(p_source_type text,p_source_id uuid,p_description text,p_actor uuid,p_lines jsonb,p_reversal uuid default null)
returns uuid language plpgsql volatile security invoker set search_path='' as $fn$
declare prior overback_private.ledger_journals%rowtype; jid uuid; row_data jsonb; normalized jsonb:='[]'::jsonb;
 debit numeric;credit numeric; total_d numeric:=0; total_c numeric:=0; account text; n int:=0; existing jsonb;
begin
 if p_source_type is null or p_source_type !~ '^[a-z][a-z0-9_]{2,63}$' or p_source_id is null or p_actor is null or p_description is null or char_length(btrim(p_description)) not between 3 and 500 or jsonb_typeof(p_lines) is distinct from 'array' or octet_length(p_lines::text)>60000 then raise exception 'invalid_journal' using errcode='22023';end if;
 if jsonb_array_length(p_lines) not between 2 and 200 then raise exception 'invalid_journal' using errcode='22023';end if;
 -- Serialize identical event sources, even if retried by a different staff member.
 perform pg_advisory_xact_lock(hashtextextended(p_source_type||':'||p_source_id::text,994113));
 for row_data in select value from jsonb_array_elements(p_lines) loop
  if jsonb_typeof(row_data) is distinct from 'object' or coalesce(row_data->>'debit','') !~ '^[0-9]{1,20}(\.[0-9]{1,6})?$' or coalesce(row_data->>'credit','') !~ '^[0-9]{1,20}(\.[0-9]{1,6})?$' then raise exception 'invalid_journal_line' using errcode='22023';end if;
  account:=row_data->>'account';debit:=(row_data->>'debit')::numeric(26,6);credit:=(row_data->>'credit')::numeric(26,6);
  if not exists(select 1 from overback_private.ledger_accounts where code=account) or (debit=0)=(credit=0) then raise exception 'invalid_journal_line' using errcode='22023';end if;
  total_d:=total_d+debit;total_c:=total_c+credit;n:=n+1;
  normalized:=normalized||jsonb_build_array(jsonb_build_object('account',account,'debit',debit,'credit',credit));
 end loop;
 if total_d<>total_c or total_d<=0 then raise exception 'unbalanced_journal' using errcode='22023';end if;
 -- A reversal must mirror every original line exactly, not just the total.
 if p_reversal is not null then
  select jsonb_agg(jsonb_build_object('account',account_code,'debit',credit_yer,'credit',debit_yer) order by line_no) into existing from overback_private.ledger_lines where journal_id=p_reversal;
  if existing is distinct from normalized or exists(select 1 from overback_private.ledger_journals where id=p_reversal and reversal_of is not null) then raise exception 'invalid_reversal' using errcode='22023';end if;
 end if;
 select * into prior from overback_private.ledger_journals where source_type=p_source_type and source_id=p_source_id;
 if found then
  select jsonb_agg(jsonb_build_object('account',account_code,'debit',debit_yer,'credit',credit_yer) order by line_no) into existing from overback_private.ledger_lines where journal_id=prior.id;
  if prior.description<>btrim(p_description) or prior.reversal_of is distinct from p_reversal or existing is distinct from normalized then raise exception 'journal_event_conflict' using errcode='22023';end if;
  return prior.id;
 end if;
 insert into overback_private.ledger_journals(source_type,source_id,description,actor_id,line_count,total_yer,reversal_of) values(p_source_type,p_source_id,btrim(p_description),p_actor,n,total_d,p_reversal) returning id into jid;
 insert into overback_private.ledger_lines(journal_id,line_no,account_code,debit_yer,credit_yer)
 select jid,ordinality::integer,value->>'account',(value->>'debit')::numeric,(value->>'credit')::numeric from jsonb_array_elements(normalized) with ordinality;
 return jid;
end $fn$;
revoke all on function overback_private.post_journal(text,uuid,text,uuid,jsonb,uuid) from public,anon,authenticated;

create function overback_private.ledger_trial_balance()
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
begin
 if not overback_private.payment_manager() then raise exception 'finance_access_denied' using errcode='42501';end if;
 return jsonb_build_object('currency','YER','journal_count',(select count(*)::text from overback_private.ledger_journals),'accounts',coalesce((select jsonb_agg(to_jsonb(q) order by q.code) from (
  select a.code,a.name_ar,a.class,coalesce(sum(l.debit_yer),0)::text as debit_yer,coalesce(sum(l.credit_yer),0)::text as credit_yer,(coalesce(sum(l.debit_yer),0)-coalesce(sum(l.credit_yer),0))::text as balance_yer
  from overback_private.ledger_accounts a left join overback_private.ledger_lines l on l.account_code=a.code group by a.code,a.name_ar,a.class
 )q),'[]'::jsonb));
end $fn$;
revoke all on function overback_private.ledger_trial_balance() from public,anon,authenticated;
grant execute on function overback_private.ledger_trial_balance() to authenticated;
create function public.overback_trial_balance()
returns jsonb language sql stable security invoker set search_path='' as $fn$ select overback_private.ledger_trial_balance() $fn$;
revoke all on function public.overback_trial_balance() from public,anon,authenticated;
grant execute on function public.overback_trial_balance() to authenticated;
