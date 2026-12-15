-- Read-only report, exact posted journal period in functional YER.
create function overback_private.period_finance_report(p_from date,p_to date)
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
declare rows jsonb; n text; d numeric;c numeric;
begin
 if not overback_private.payment_manager() then raise exception 'finance_access_denied' using errcode='42501';end if;
 if p_from is null or p_to is null or p_to<p_from or p_to-p_from>365 or p_from<date '2000-01-01' or p_to>(statement_timestamp() at time zone 'Asia/Aden')::date then raise exception 'invalid_report_period' using errcode='22023';end if;
 select count(*)::text into n from overback_private.ledger_journals where business_date between p_from and p_to;
 select coalesce(jsonb_agg(to_jsonb(q) order by q.code),'[]'::jsonb),coalesce(sum(q.debit_yer::numeric),0),coalesce(sum(q.credit_yer::numeric),0)
 into rows,d,c from (
 select a.code,a.name_ar,a.class,coalesce(x.d,0)::text debit_yer,coalesce(x.c,0)::text credit_yer,(coalesce(x.d,0)-coalesce(x.c,0))::text balance_yer
 from overback_private.ledger_accounts a left join (
 select l.account_code,sum(l.debit_yer) d,sum(l.credit_yer) c from overback_private.ledger_journals j join overback_private.ledger_lines l on l.journal_id=j.id
 where j.business_date between p_from and p_to group by l.account_code
 )x on x.account_code=a.code
 )q;
 return jsonb_build_object('from',p_from::text,'to',p_to::text,'currency','YER','journal_count',n,'balanced',d=c,'accounts',rows);
end $fn$;
create function public.overback_period_finance_report(p_from date,p_to date)
returns jsonb language sql stable security invoker set search_path='' as $fn$ select overback_private.period_finance_report(p_from,p_to) $fn$;
revoke all on function overback_private.period_finance_report(date,date),public.overback_period_finance_report(date,date) from public,anon,authenticated;
grant execute on function overback_private.period_finance_report(date,date),public.overback_period_finance_report(date,date) to authenticated;
