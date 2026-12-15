-- Local-only owner facade tests after all operational accounting fixtures.
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $$begin
 begin perform public.overback_post_approved_opening(current_setting('qa.posting_id')::uuid,'QA post');raise exception 'accountant posted opening';exception when insufficient_privilege then null;end;
 begin perform public.overback_change_finance_account_state(gen_random_uuid(),current_setting('qa.opening_cash_id')::uuid,'closed','QA denial');raise exception 'accountant lifecycle allowed';exception when insufficient_privilege then null;end;
end$$;
reset role;
set local role anon;
do $$begin
 begin perform public.overback_post_approved_opening(null,null);raise exception 'anon posting';exception when insufficient_privilege then null;end;
 begin perform public.overback_change_finance_account_state(null,null,null,null);raise exception 'anon lifecycle';exception when insufficient_privilege then null;end;
end$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"11b40000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"11b40000-0000-4000-8000-000000000091"}',true);
do $$declare p uuid:=current_setting('qa.posting_id')::uuid; j uuid; a uuid:=gen_random_uuid(); req uuid:=gen_random_uuid(); close_req uuid:=gen_random_uuid();begin
 j:=public.overback_post_approved_opening(p,'QA post');
 if j is distinct from public.overback_post_approved_opening(p,'QA post') then raise exception 'owner post replay mismatch';end if;
 begin perform public.overback_post_approved_opening(p,'QA changed');raise exception 'post conflict accepted';exception when invalid_parameter_value then null;end;
 begin perform public.overback_post_approved_opening(gen_random_uuid(),'QA second opening');raise exception 'second opening allowed';exception when invalid_parameter_value then null;end;
 perform public.overback_register_finance_subaccount(a,'cash','QA owner lifecycle','qa-owner-lifecycle','YER',null);
 if public.overback_change_finance_account_state(req,a,'active','QA activate')<>'active' or public.overback_change_finance_account_state(req,a,'active','QA activate')<>'active' then raise exception 'owner activation mismatch';end if;
 if public.overback_change_finance_account_state(close_req,a,'closed','QA close')<>'closed' or public.overback_change_finance_account_state(close_req,a,'closed','QA close')<>'closed' then raise exception 'owner closure mismatch';end if;
 begin perform public.overback_change_finance_account_state(gen_random_uuid(),a,'active','QA reopen');raise exception 'owner reopened closed account';exception when invalid_parameter_value then null;end;
 begin perform public.overback_change_finance_account_state(gen_random_uuid(),current_setting('qa.opening_cash_id')::uuid,'closed','QA nonzero');raise exception 'owner closed nonzero account';exception when invalid_parameter_value then null;end;
 if has_function_privilege('authenticated','overback_private.post_approved_opening(uuid,text)','EXECUTE') or has_function_privilege('authenticated','overback_private.change_finance_account_state(uuid,uuid,text,text)','EXECUTE') then raise exception 'raw internal mutation exposed';end if;
end$$;
reset role;
do $$begin
 if (select count(*) from overback_private.ledger_journals where source_type='opening_balance')<>1 then raise exception 'owner replay duplicated opening';end if;
 if not exists(select 1 from overback_private.finance_account_events e join overback_private.finance_subaccounts a on a.id=e.subaccount_id where a.identity_key='qa-owner-lifecycle' and e.state='closed' and e.actor_id='11b40000-0000-4000-8000-000000000090') then raise exception 'owner lifecycle audit missing';end if;
end$$;
set constraints all immediate;
set constraints all deferred;
reset role;
