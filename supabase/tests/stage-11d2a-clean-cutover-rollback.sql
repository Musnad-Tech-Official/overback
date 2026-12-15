-- Clean local launch boundary, separate rollback transaction. No old orders or ledger activity.
set local role anon;
do $$begin begin perform public.overback_customer_checkout_ready();raise exception 'anonymous checkout status exposed';exception when insufficient_privilege then null;end;end$$;
reset role;
reset role;
insert into auth.users(id,email,email_confirmed_at,is_anonymous) values('11b40000-0000-4000-8000-000000000090','owner-cutover-qa@example.invalid',now(),false);
insert into auth.sessions(id,user_id) values('11b40000-0000-4000-8000-000000000091','11b40000-0000-4000-8000-000000000090');
insert into public.staff_memberships(user_id,role,active) values('11b40000-0000-4000-8000-000000000090','owner',true);
update public.staff_memberships set role='accountant',active=true where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
do $$declare a uuid;q jsonb;lines jsonb:='[{"variant_id":"34050000-0000-4000-8000-000000000030","quantity":1}]';begin
 select id into strict a from public.customer_addresses where active;
 if public.overback_customer_checkout_ready() is distinct from false then raise exception 'pre-cutover checkout incorrectly ready';end if;
 q:=public.overback_checkout_quote(a,'YER',lines);
 begin perform public.overback_reserve_checkout(gen_random_uuid(),a,'YER',lines,q);raise exception 'pre-cutover reserve allowed';exception when invalid_parameter_value then if sqlerrm<>'accounting_not_enabled' then raise;end if;end;
 begin perform public.overback_place_cod_order(gen_random_uuid());raise exception 'pre-cutover order allowed';exception when invalid_parameter_value then if sqlerrm<>'accounting_not_enabled' then raise;end if;end;
 begin perform public.overback_accounting_readiness();raise exception 'customer readiness access';exception when insufficient_privilege then null;end;
end$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $$begin
 if public.overback_accounting_readiness()->>'ready'<>'false' then raise exception 'empty accounting ready';end if;
end$$;
reset role;
select set_config('qa.cutover_supplier',(select id::text from public.inventory_suppliers where name_ar='QA supplier'),true);
set local role authenticated;
do $$declare p uuid:=gen_random_uuid(); c uuid:=gen_random_uuid(); d uuid:=gen_random_uuid(); s uuid:=gen_random_uuid(); v text;begin
 perform public.overback_register_finance_subaccount(c,'cash','QA YER','qa-cutover-yer','YER',null);
 perform public.overback_register_finance_subaccount(d,'cash','QA SAR','qa-cutover-sar','SAR',null);
 perform public.overback_register_finance_subaccount(s,'supplier','QA supplier','qa-cutover-supplier','YER',current_setting('qa.cutover_supplier')::uuid);
 perform set_config('qa.cutover_p',p::text,true);perform set_config('qa.cutover_yer',c::text,true);perform set_config('qa.cutover_sar',d::text,true);perform set_config('qa.cutover_payable',s::text,true);
 v:=public.overback_opening_preview()->>'inventory_value_yer';
 perform public.overback_prepare_opening(p,'QA clean documented stock',v,v,'[]');
 begin perform public.overback_post_approved_opening(p,'QA denied');raise exception 'accountant opening allowed';exception when insufficient_privilege then null;end;
end$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"11b40000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"11b40000-0000-4000-8000-000000000091"}',true);
do $$declare p uuid:=current_setting('qa.cutover_p')::uuid;begin
 perform public.overback_decide_opening(p,'approved','QA independent approval');
 perform public.overback_post_approved_opening(p,'QA opening actual');
 if public.overback_accounting_readiness()->>'ready'<>'false' then raise exception 'inactive accounts accepted';end if;
 begin perform overback_private.enable_accounting(p);raise exception 'client activation allowed';exception when insufficient_privilege then null;end;
end$$;
reset role;
do $$declare p uuid:=current_setting('qa.cutover_p')::uuid;begin
 begin perform overback_private.enable_accounting(p);raise exception 'unready activation allowed';exception when invalid_parameter_value then if sqlerrm<>'accounting_not_ready' then raise;end if;end;
end$$;
set local role authenticated;
do $$declare a uuid;begin
 foreach a in array array[current_setting('qa.cutover_yer')::uuid,current_setting('qa.cutover_sar')::uuid,current_setting('qa.cutover_payable')::uuid] loop
  perform public.overback_change_finance_account_state(gen_random_uuid(),a,'active','QA activate');
 end loop;
 if public.overback_accounting_readiness()->>'ready'<>'true' then raise exception 'clean ready check failed: %',public.overback_accounting_readiness();end if;
end$$;
reset role;
do $$declare p uuid:=current_setting('qa.cutover_p')::uuid;begin
 if not overback_private.enable_accounting(p) or not overback_private.enable_accounting(p) then raise exception 'activation replay failed';end if;
 begin perform overback_private.enable_accounting(gen_random_uuid());raise exception 'activation conflict allowed';exception when invalid_parameter_value then null;end;
 if (select count(*) from overback_private.accounting_cutover)<>1 or (select count(*) from overback_private.ledger_journals)<>1 then raise exception 'activation invented posting';end if;
end$$;
set local role authenticated;
do $$begin
 if public.overback_accounting_readiness()->>'enabled'<>'true' then raise exception 'enabled read model';end if;
 begin perform public.overback_change_finance_account_state(gen_random_uuid(),current_setting('qa.cutover_yer')::uuid,'closed','QA last drawer');raise exception 'last active drawer closed';exception when invalid_parameter_value then if sqlerrm<>'last_active_cash_account' then raise;end if;end;
 begin insert into public.payment_destinations(kind,provider,beneficiary,account_number,currency_code,active) values('wallet','QA unlinked','QA','QA-NEW','YER',true);raise exception 'active unmapped destination accepted';exception when invalid_parameter_value then null;end;
end$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
do $$declare a uuid;q jsonb;r jsonb;o uuid;lines jsonb:='[{"variant_id":"34050000-0000-4000-8000-000000000030","quantity":1}]';begin
 select id into strict a from public.customer_addresses where active;
 if public.overback_customer_checkout_ready() is distinct from true then raise exception 'post-cutover checkout not ready';end if;
 q:=public.overback_checkout_quote(a,'YER',lines);
 r:=public.overback_reserve_checkout(gen_random_uuid(),a,'YER',lines,q);
 o:=public.overback_place_cod_order((r->>'hold_id')::uuid);
 if o is distinct from public.overback_place_cod_order((r->>'hold_id')::uuid) then raise exception 'post-cutover order retry failed';end if;
end$$;
reset role;
set constraints all immediate;
