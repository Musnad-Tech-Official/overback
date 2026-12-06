-- Local rollback only, following 11B6 opening posting fixture.
reset role;
do $$begin
 if exists(select 1 from overback_private.finance_account_events) then raise exception 'migration activated account';end if;
 if has_function_privilege('authenticated','overback_private.change_finance_account_state(uuid,uuid,text,text)','EXECUTE') or has_table_privilege('authenticated','overback_private.finance_account_events','SELECT') or has_function_privilege('anon','public.overback_finance_account_lifecycle(uuid)','EXECUTE') then raise exception 'lifecycle exposure';end if;
end$$;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $$declare a uuid:=current_setting('qa.opening_cash_id')::uuid; r jsonb;begin
 r:=public.overback_finance_account_lifecycle(a);
 if r->>'state'<>'pending' or (r->>'original_balance')::numeric<>123.45 or (r->>'balance_yer')::numeric<>123.45 or r->>'opening_posted'<>'true' then raise exception 'lifecycle initial state mismatch';end if;
 begin perform overback_private.change_finance_account_state(gen_random_uuid(),a,'active','QA denied');raise exception 'client lifecycle mutation allowed';exception when insufficient_privilege then null;end;
end$$;
reset role;
select set_config('request.jwt.claims','{"sub":"11b40000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"11b40000-0000-4000-8000-000000000091"}',true);
do $$declare cash_id uuid:=current_setting('qa.opening_cash_id')::uuid; wallet_id uuid; req uuid:=gen_random_uuid(); close_req uuid:=gen_random_uuid();begin
 select id into wallet_id from overback_private.finance_subaccounts where identity_key='qa-map-wallet';
 if wallet_id is null then raise exception 'missing wallet fixture';end if;
 if overback_private.change_finance_account_state(req,cash_id,'active','QA activate')<>'active' or overback_private.change_finance_account_state(req,cash_id,'active','QA activate')<>'active' then raise exception 'activation retry mismatch';end if;
 begin perform overback_private.change_finance_account_state(req,cash_id,'active','QA changed');raise exception 'transition conflict accepted';exception when invalid_parameter_value then null;end;
 begin perform overback_private.change_finance_account_state(gen_random_uuid(),cash_id,'closed','QA nonzero');raise exception 'nonzero account closed';exception when invalid_parameter_value then null;end;
 begin perform overback_private.change_finance_account_state(gen_random_uuid(),wallet_id,'closed','QA active destination');raise exception 'linked active wallet closed';exception when invalid_parameter_value then null;end;
 update public.payment_destinations d set active=false from overback_private.finance_destination_links l where d.id=l.destination_id and l.subaccount_id=wallet_id;
 if overback_private.change_finance_account_state(close_req,wallet_id,'closed','QA close zero')<>'closed' or overback_private.change_finance_account_state(close_req,wallet_id,'closed','QA close zero')<>'closed' then raise exception 'closure retry mismatch';end if;
 begin perform overback_private.change_finance_account_state(gen_random_uuid(),wallet_id,'active','QA reopen');raise exception 'closed identity reactivated';exception when invalid_parameter_value then null;end;
 begin
  update public.payment_destinations d set active=true from overback_private.finance_destination_links l where d.id=l.destination_id and l.subaccount_id=wallet_id;
  raise exception 'closed destination reactivated';
 exception when invalid_parameter_value then null;end;
 if overback_private.finance_account_state(cash_id)<>'active' or overback_private.finance_account_state(wallet_id)<>'closed' then raise exception 'transition read mismatch';end if;
end$$;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000020","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000021"}',true);
do $$begin
 begin perform public.overback_finance_account_lifecycle(current_setting('qa.opening_cash_id')::uuid);raise exception 'courier lifecycle read';exception when insufficient_privilege then null;end;
end$$;
reset role;
