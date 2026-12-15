-- Local rollback following 11C4 SAR COD. Legacy earlier settlement remains historical.
reset role;
select set_config('request.jwt.claims','{"sub":"11b40000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"11b40000-0000-4000-8000-000000000091"}',true);
do $$declare a uuid; pending uuid:=gen_random_uuid();begin
 select id into strict a from overback_private.finance_subaccounts where identity_key='qa-sar-cash';
 perform overback_private.change_finance_account_state(gen_random_uuid(),a,'active','QA activate SAR drawer');
 perform public.overback_register_finance_subaccount(pending,'cash','QA pending SAR','qa-pending-sar','SAR',null);
 perform set_config('qa.settlement_cash',a::text,true);
 perform set_config('qa.settlement_pending',pending::text,true);
end$$;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000020","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000021"}',true);
do $$begin
 begin perform public.overback_settle_accounted_collection(null,null,'1','QA denial');raise exception 'courier settlement allowed';exception when insufficient_privilege then null;end;
 begin perform public.overback_settlement_cash_options();raise exception 'courier cash options allowed';exception when insufficient_privilege then null;end;
end$$;
reset role;
update public.staff_memberships set role='accountant' where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $$declare o uuid; amt text; a uuid:=current_setting('qa.settlement_cash')::uuid; options jsonb;begin
 select order_id into strict o from qa_cod_accounting;
 select q->>'amount' into strict amt from jsonb_array_elements(public.overback_collection_queue(false,0)) q where q->>'order_id'=o::text;
 options:=public.overback_settlement_cash_options();
 if options->>'enabled'<>'true' or not exists(select 1 from jsonb_array_elements(options->'accounts') q where q->>'id'=a::text and q->>'currency_code'='SAR') or exists(select 1 from jsonb_array_elements(options->'accounts') q where q->>'id'=current_setting('qa.settlement_pending')) then raise exception 'cash options mismatch';end if;
 begin perform public.overback_settle_collection(o,amt,'QA legacy');raise exception 'legacy bypass accepted';exception when invalid_parameter_value then if sqlerrm<>'receiving_account_required' then raise;end if;end;
 begin perform public.overback_settle_accounted_collection(o,current_setting('qa.opening_cash_id')::uuid,amt,'QA wrong currency');raise exception 'wrong currency accepted';exception when invalid_parameter_value then null;end;
 begin perform public.overback_settle_accounted_collection(o,current_setting('qa.settlement_pending')::uuid,amt,'QA pending');raise exception 'pending cash accepted';exception when invalid_parameter_value then null;end;
 begin perform public.overback_settle_accounted_collection(o,a,'0','QA wrong amount');raise exception 'wrong amount accepted';exception when invalid_parameter_value then null;end;
 if not exists(select 1 from jsonb_array_elements(public.overback_collection_queue(false,0)) q where q->>'order_id'=o::text) then raise exception 'failed settlement removed collection';end if;
 if public.overback_settle_accounted_collection(o,a,amt,'QA exact cash received')<>'settled' or public.overback_settle_accounted_collection(o,a,amt,'QA exact cash received')<>'settled' then raise exception 'settlement retry mismatch';end if;
 begin perform public.overback_settle_accounted_collection(o,a,amt,'QA different note');raise exception 'conflicting settlement accepted';exception when invalid_parameter_value then null;end;
 if not exists(select 1 from jsonb_array_elements(public.overback_collection_queue(true,0)) q where q->>'order_id'=o::text and q->>'receiving_account_label'='QA SAR cash') then raise exception 'settled account missing';end if;
end$$;
reset role;
do $$declare o uuid; a uuid:=current_setting('qa.settlement_cash')::uuid; c overback_private.courier_collections%rowtype; b record;begin
 select order_id into strict o from qa_cod_accounting;
 select * into strict c from overback_private.courier_collections where order_id=o;
 if (select count(*) from overback_private.ledger_journals where source_type='courier_settlement')<>1 then raise exception 'duplicate settlement journal';end if;
 if not exists(select 1 from overback_private.courier_settlement_postings p join overback_private.finance_subledger_lines s on s.journal_id=p.journal_id and s.line_no=1 where p.order_id=o and p.subaccount_id=a and s.subaccount_id=a and s.original_amount=c.amount and s.amount_yer=c.amount_yer and s.currency_code='SAR') then raise exception 'settlement subledger mismatch';end if;
 select * into strict b from overback_private.finance_account_balance(a);
 if b.original_balance<>2.50+c.amount or b.balance_yer<>312.50+c.amount_yer then raise exception 'cash balance mismatch';end if;
 if (select coalesce(sum(debit_yer-credit_yer),0) from overback_private.ledger_lines where account_code='1120')<>0 then raise exception 'custody not cleared';end if;
 if exists(select 1 from overback_private.courier_settlement_postings p where p.order_id<>o) then raise exception 'historic settlement fabricated';end if;
end$$;
set constraints all immediate;
set constraints all deferred;
reset role;
