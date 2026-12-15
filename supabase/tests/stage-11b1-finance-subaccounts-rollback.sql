-- Local rollback fixtures only. No real subaccounts or opening balances.
reset role;
do $$begin
 if exists(select 1 from overback_private.finance_subaccounts) then raise exception 'migration invented accounts';end if;
 if has_function_privilege('anon','public.overback_register_finance_subaccount(uuid,text,text,text,text,uuid)','EXECUTE') or has_function_privilege('anon','public.overback_opening_preview()','EXECUTE') or has_table_privilege('authenticated','overback_private.finance_subaccounts','SELECT') then raise exception 'subaccount exposure';end if;
end$$;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $$declare aid uuid:=gen_random_uuid(); before_preview jsonb; after_preview jsonb; rows jsonb;begin
 before_preview:=public.overback_opening_preview();
 if before_preview->>'opening_posted'<>'false' then raise exception 'unexpected opening';end if;
 if public.overback_register_finance_subaccount(aid,'cash','QA cash','QA-CASH','YER',null) is distinct from aid then raise exception 'create failed';end if;
 if public.overback_register_finance_subaccount(aid,'cash','QA cash','qa-cash','YER',null) is distinct from aid then raise exception 'retry failed';end if;
 begin perform public.overback_register_finance_subaccount(aid,'cash','QA altered','qa-cash','YER',null);raise exception 'conflicting retry accepted';exception when invalid_parameter_value then null;end;
 begin perform public.overback_register_finance_subaccount(gen_random_uuid(),'cash','QA duplicate','qa-cash','YER',null);raise exception 'duplicate identity accepted';exception when unique_violation then null;end;
 begin perform public.overback_register_finance_subaccount(gen_random_uuid(),'supplier','QA invalid','qa-supplier','YER',null);raise exception 'unlinked supplier accepted';exception when invalid_parameter_value then null;end;
 rows:=public.overback_finance_subaccounts(0);
 if jsonb_array_length(rows)<>1 or rows->0->>'control_code'<>'1100' then raise exception 'subaccount list mismatch';end if;
 after_preview:=public.overback_opening_preview();
 if after_preview->>'subaccount_count'<>'1' or after_preview->>'journal_count' is distinct from before_preview->>'journal_count' or after_preview->>'inventory_value_yer' is distinct from before_preview->>'inventory_value_yer' then raise exception 'subaccount creation altered balances';end if;
 begin perform count(*) from overback_private.finance_subaccounts;raise exception 'direct private read allowed';exception when insufficient_privilege then null;end;
end$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000020","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000021"}',true);
do $$begin
 begin perform public.overback_finance_subaccounts(0);raise exception 'courier subaccount access';exception when insufficient_privilege then null;end;
 begin perform public.overback_opening_preview();raise exception 'courier opening access';exception when insufficient_privilege then null;end;
 begin perform public.overback_register_finance_subaccount(gen_random_uuid(),'cash','QA denied','qa-denied','YER',null);raise exception 'courier subaccount creation';exception when insufficient_privilege then null;end;
end$$;
reset role;

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $$declare rows jsonb;begin
 rows:=public.overback_finance_supplier_options('');
 if jsonb_typeof(rows)<>'array' or jsonb_array_length(rows)>51 then raise exception 'invalid supplier options';end if;
 if exists(select 1 from jsonb_array_elements(rows) as t(v) where v- 'id'-'name_ar'<>'{}'::jsonb) then raise exception 'supplier info leaked';end if;
end$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000020","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000021"}',true);
do $$begin
 begin perform public.overback_finance_supplier_options('');raise exception 'courier supplier access';exception when insufficient_privilege then null;end;
end$$;
reset role;
