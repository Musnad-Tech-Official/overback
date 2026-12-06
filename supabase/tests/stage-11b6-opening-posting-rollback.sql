-- Only run in the existing local rollback transaction after 11B3/4 fixtures.
reset role;
do $$begin
 if exists(select 1 from overback_private.opening_postings) or exists(select 1 from overback_private.finance_subledger_lines) then raise exception 'migration invented posting';end if;
 if has_function_privilege('authenticated','overback_private.post_approved_opening(uuid,text)','EXECUTE') or has_table_privilege('authenticated','overback_private.finance_subledger_lines','SELECT') then raise exception 'posting exposed';end if;
end$$;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"11b40000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"11b40000-0000-4000-8000-000000000091"}',true);
select public.overback_revoke_opening_approval(current_setting('qa.replacement_id')::uuid,'QA replace for posting');
reset role;
select set_config('qa.opening_cash_id',(select id::text from overback_private.finance_subaccounts where kind='cash' and identity_key='qa-cash'),true);
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $$declare pid uuid:=gen_random_uuid(); v text;begin
 v:=public.overback_opening_preview()->>'inventory_value_yer';
 perform public.overback_prepare_opening(pid,'QA actual evidence',v,(v::numeric+123.45)::text,jsonb_build_array(jsonb_build_object('subaccount_id',current_setting('qa.opening_cash_id'),'amount','123.45','rate_id',null)));
 perform set_config('qa.posting_id',pid::text,true);
end$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"11b40000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"11b40000-0000-4000-8000-000000000091"}',true);
select public.overback_decide_opening(current_setting('qa.posting_id')::uuid,'approved','QA independent approval');
do $$begin
 begin perform overback_private.post_approved_opening(current_setting('qa.posting_id')::uuid,'QA post');raise exception 'client posting exposed';exception when insufficient_privilege then null;end;
end$$;
reset role;
do $$declare v uuid;begin
 select variant_id into v from public.inventory_balances where quantity>0 order by variant_id limit 1;
 if v is null then raise exception 'missing stock fixture';end if;
 begin
  update public.inventory_balances set stock_value_yer=stock_value_yer+1 where variant_id=v;
  perform overback_private.post_approved_opening(current_setting('qa.posting_id')::uuid,'QA post');
  raise exception 'stale opening posted';
 exception when serialization_failure then null;end;
 if exists(select 1 from overback_private.opening_postings) then raise exception 'stale opening not rolled back';end if;
end$$;
do $$declare jid uuid; pid uuid:=current_setting('qa.posting_id')::uuid;begin
 jid:=overback_private.post_approved_opening(pid,'QA post');
 if jid is distinct from overback_private.post_approved_opening(pid,'QA post') then raise exception 'opening replay mismatch';end if;
 begin perform overback_private.post_approved_opening(pid,'QA changed');raise exception 'conflicting replay accepted';exception when invalid_parameter_value then null;end;
 if (select count(*) from overback_private.ledger_journals where source_type='opening_balance')<>1 or not exists(select 1 from overback_private.finance_subledger_lines s join overback_private.ledger_lines l using(journal_id,line_no) where s.journal_id=jid and s.original_amount=123.45 and s.amount_yer=123.45 and l.account_code='1100' and l.debit_yer=123.45) then raise exception 'opening subledger mismatch';end if;
 begin perform public.overback_revoke_opening_approval(pid,'QA forbid');raise exception 'posted opening revoked';exception when invalid_parameter_value then null;end;
end$$;
set constraints all immediate;
set constraints all deferred;
reset role;
