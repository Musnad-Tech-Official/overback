reset role;
savepoint qa_period_finance;
-- Fixture already has the posted opening. Compare a bounded report against the source ledger.
set constraints all immediate;
do $$declare today date:=(now() at time zone 'Asia/Aden')::date;begin
 perform set_config('qa.period_journals',(select count(*)::text from overback_private.ledger_journals where business_date=today),true);
 perform set_config('qa.period_debits',(select coalesce(sum(l.debit_yer),0)::text from overback_private.ledger_journals j join overback_private.ledger_lines l on l.journal_id=j.id where j.business_date=today),true);
end$$;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"11b40000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"11b40000-0000-4000-8000-000000000091"}',true);
do $$declare today date:=(now() at time zone 'Asia/Aden')::date;r jsonb;empty_report jsonb;begin
 r:=public.overback_period_finance_report(today,today);
 if r->>'journal_count' is distinct from current_setting('qa.period_journals') or r->>'balanced' is distinct from 'true' or r->>'currency' is distinct from 'YER' or (select sum((v->>'debit_yer')::numeric) from jsonb_array_elements(r->'accounts') v) is distinct from current_setting('qa.period_debits')::numeric then raise exception 'period ledger mismatch';end if;
 if (select sum((v->>'balance_yer')::numeric) from jsonb_array_elements(r->'accounts') v)<>0 then raise exception 'period ledger imbalance';end if;
 empty_report:=public.overback_period_finance_report(date '2000-01-01',date '2000-01-01');
 if empty_report->>'journal_count'<>'0' or exists(select 1 from jsonb_array_elements(empty_report->'accounts') v where (v->>'debit_yer')::numeric<>0 or (v->>'credit_yer')::numeric<>0) then raise exception 'empty period mismatch';end if;
 begin perform public.overback_period_finance_report(today-366,today);raise exception 'unbounded finance report';exception when invalid_parameter_value then null;end;
end$$;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
do $$begin
 begin perform public.overback_period_finance_report(current_date,current_date);raise exception 'customer finance report';exception when insufficient_privilege then null;end;
end$$;
reset role;
set local role anon;
do $$begin
 begin perform public.overback_period_finance_report(current_date,current_date);raise exception 'anonymous finance report';exception when insufficient_privilege then null;end;
end$$;
reset role;
rollback to savepoint qa_period_finance;
release savepoint qa_period_finance;
set constraints all deferred;
