reset role;
savepoint qa_draft_accounts;
insert into auth.users(id,email,email_confirmed_at,is_anonymous) values('11b40000-0000-4000-8000-000000000090','owner-draft-qa@example.invalid',now(),false);
insert into auth.sessions(id,user_id) values('11b40000-0000-4000-8000-000000000091','11b40000-0000-4000-8000-000000000090');
insert into public.staff_memberships(user_id,role,active) values('11b40000-0000-4000-8000-000000000090','owner',true);
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
do $$begin
 begin perform public.overback_prepare_missing_finance_accounts();raise exception 'customer draft setup';exception when insufficient_privilege then null;end if;
end$$;
select set_config('request.jwt.claims','{"sub":"11b40000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"11b40000-0000-4000-8000-000000000091"}',true);
do $$declare r jsonb;begin
 r:=public.overback_prepare_missing_finance_accounts();
 if (r->>'cash_created')::int<1 or (r->>'suppliers_created')::int<1 then raise exception 'missing draft identities';end if;
 if public.overback_prepare_missing_finance_accounts() is distinct from '{"cash_created":0,"suppliers_created":0}'::jsonb then raise exception 'draft identities not idempotent';end if;
 if public.overback_accounting_readiness()->>'enabled'<>'false' then raise exception 'draft enabled accounting';end if;
end$$;
reset role;
do $$begin
 if exists(select 1 from overback_private.ledger_journals) or exists(select 1 from overback_private.opening_proposals) or exists(select 1 from overback_private.finance_destination_links) or exists(select 1 from overback_private.accounting_cutover) then raise exception 'draft setup wrote financial entries';end if;
 if exists(select 1 from overback_private.finance_subaccounts a where overback_private.finance_account_state(a.id)<>'pending') then raise exception 'draft account activated';end if;
end$$;
set local role anon;
do $$begin
 begin perform public.overback_prepare_missing_finance_accounts();raise exception 'anonymous draft setup';exception when insufficient_privilege then null;end if;
end$$;
reset role;
rollback to savepoint qa_draft_accounts;
release savepoint qa_draft_accounts;
