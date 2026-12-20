-- Run inside verify-hosted-commerce-upgrade after the independent cutover test.
savepoint expenses;
reset role;
set constraints all deferred;
do $$declare j uuid;begin
 j:=overback_private.post_journal('expense_fixture',gen_random_uuid(),'QA cash',gen_random_uuid(),
 '[{"account":"1100","debit":1000,"credit":0},{"account":"3100","debit":0,"credit":1000}]');
 insert into overback_private.finance_subledger_lines(journal_id,line_no,subaccount_id,currency_code,original_amount,rate_id,yer_per_unit,amount_yer)
 values(j,1,current_setting('qa.cutover_yer')::uuid,'YER',1000,null,1,1000);
 if has_function_privilege('anon','public.overback_owner_expenses(jsonb)','execute') then raise exception 'anonymous access';end if;
end$$;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $$begin
 begin perform public.overback_owner_expenses('{"action":"list"}'); raise exception 'non-owner access';exception when insufficient_privilege then null;end;
end$$;
select set_config('request.jwt.claims','{"sub":"11b40000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"11b40000-0000-4000-8000-000000000091"}',true);
do $$declare
 a uuid:=current_setting('qa.cutover_yer')::uuid;
 p jsonb:=jsonb_build_object('action','pay','request',gen_random_uuid(),'account',a,'amount','710.75','reason','QA power','category','power');
 r jsonb:=jsonb_build_object('action','reverse','original',p->>'request','reason','QA reversal','request',gen_random_uuid());
 x jsonb;
begin
 perform public.overback_owner_expenses(p); perform public.overback_owner_expenses(p);
 x:=public.overback_owner_expenses('{"action":"list"}');
 if jsonb_array_length(x->'rows')<>1 or (x#>>'{rows,0,amount}')::numeric<>710.75 or not exists(select from jsonb_array_elements(x->'accounts') e where e->>'id'=a::text and (e->>'balance')::numeric=289.25) then raise exception 'incorrect balance';end if;
 begin perform public.overback_owner_expenses(p||'{"amount":"2"}');raise exception 'payload replay allowed';exception when others then if sqlerrm<>'expense_conflict' then raise;end if;end;
 begin perform public.overback_owner_expenses(p||jsonb_build_object('request',gen_random_uuid()));raise exception 'overdraft';exception when others then if sqlerrm<>'insufficient_balance' then raise;end if;end;
 begin perform public.overback_owner_expenses(p||jsonb_build_object('request',gen_random_uuid(),'account',current_setting('qa.cutover_sar')));raise exception 'currency mismatch';exception when others then if sqlerrm<>'account_unavailable' then raise;end if;end;
 perform public.overback_owner_expenses(r);perform public.overback_owner_expenses(r);
 begin perform public.overback_owner_expenses(r||jsonb_build_object('request',gen_random_uuid()));raise exception 'double reversal';exception when others then if sqlerrm<>'expense_reversed' then raise;end if;end;
end$$;
reset role;
set constraints all immediate;
do $$begin
 if (select count(*) from overback_private.expense_vouchers)<>2 or
 (select sum(debit_yer-credit_yer) from overback_private.ledger_lines where account_code='5300')<>0 or
 (select original_balance from overback_private.finance_account_balance(current_setting('qa.cutover_yer')::uuid))<>1000 then raise exception 'expense reconciliation failed';end if;
end$$;
rollback to expenses;
release savepoint expenses;
